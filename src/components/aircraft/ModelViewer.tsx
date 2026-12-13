'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GooseModel } from '@/lib/aircraft/goose';
import { cowlProfile } from '@/lib/aircraft/goose';
import * as L from '@/lib/aircraft/goose/lines';

const WOOD: Record<string, number> = {
  hull: 0xd9bb8c,
  wing: 0xe3c9a0,
  tail: 0xdcc096,
  nacelle: 0xcfae7e,
  float: 0xe0c494,
  prop: 0xb98f5a,
};
const TINT: Record<string, number> = {
  hull: 0x8a8a84,
  wing: 0x4f86c6,
  tail: 0x9a6fc0,
  nacelle: 0xd0763a,
  float: 0x5aa85e,
  prop: 0xc0a040,
};

interface Props {
  model: GooseModel | null;
  hidden: Record<string, boolean>;
  colorByGroup: boolean;
  showCowl: boolean;
  showCords: boolean;
}

export default function ModelViewer({ model, hidden, colorByGroup, showCowl, showCords }: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const ctx = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    root: THREE.Group;
    render: () => void;
    framed: boolean;
  } | null>(null);

  // one renderer for the life of the component
  useEffect(() => {
    const el = mount.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0xf5f5f0);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 1, 2000);
    camera.up.set(0, 0, 1);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb0a590, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-60, -90, 160);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(120, 80, -40);
    scene.add(fill);
    const root = new THREE.Group();
    scene.add(root);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    const render = () => renderer.render(scene, camera);
    controls.addEventListener('change', render);
    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    ctx.current = { renderer, scene, camera, controls, root, render, framed: false };
    resize();
    return () => {
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      ctx.current = null;
    };
  }, []);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    // clear
    c.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    c.root.clear();
    if (!model) {
      c.render();
      return;
    }
    const mats = new Map<string, THREE.Material>();
    const mat = (g: string) => {
      if (!mats.has(g))
        mats.set(g, new THREE.MeshStandardMaterial({ color: (colorByGroup ? TINT : WOOD)[g] ?? 0xd9bb8c, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }));
      return mats.get(g)!;
    };
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x5b4a32, transparent: true, opacity: 0.35 });
    for (const part of model.parts) {
      if (hidden[part.group]) continue;
      const shape = new THREE.Shape(part.shape.outer.map(([a, b]) => new THREE.Vector2(a, b)));
      for (const h of part.shape.holes) shape.holes.push(new THREE.Path(h.map(([a, b]) => new THREE.Vector2(a, b))));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: part.thickness, bevelEnabled: false, curveSegments: 1 });
      geo.translate(0, 0, -part.thickness / 2);
      const edges = new THREE.EdgesGeometry(geo, 35);
      for (const mirrored of part.mirror ? [false, true] : [false]) {
        const s = mirrored ? -1 : 1;
        const f = part.frame;
        const u = new THREE.Vector3(f.u[0], s * f.u[1], f.u[2]);
        const v = new THREE.Vector3(f.v[0], s * f.v[1], f.v[2]);
        const n = new THREE.Vector3().crossVectors(u, v);
        const mtx = new THREE.Matrix4().makeBasis(u, v, n).setPosition(f.o[0], s * f.o[1], f.o[2]);
        const mesh = new THREE.Mesh(geo, mat(part.group));
        mesh.applyMatrix4(mtx);
        c.root.add(mesh);
        const line = new THREE.LineSegments(edges, edgeMat);
        line.applyMatrix4(mtx);
        c.root.add(line);
      }
    }
    const k = 1 / model.params.scale;
    if (showCowl && !hidden.nacelle) {
      const { outer, inner } = cowlProfile(model);
      const pts = [...outer, ...inner.slice().reverse(), outer[0]].map(([x, r]) => new THREE.Vector2(r, x));
      const lathe = new THREE.LatheGeometry(pts, 72);
      const cm = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.5, metalness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
      for (const s of [1, -1]) {
        const mesh = new THREE.Mesh(lathe, cm);
        // lathe axis is +Y; turn it to +X (aft)
        mesh.rotation.z = -Math.PI / 2;
        mesh.position.set(L.NACELLE.cowlFront * k, s * L.NACELLE.y * k, L.NACELLE.z * k);
        c.root.add(mesh);
      }
    }
    if (showCords) {
      const top = model.dims.height * 0.75 + 14;
      const pos: number[] = [];
      for (const h of model.hang) pos.push(h.at[0], h.at[1], h.at[2], h.at[0], h.at[1], top);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      c.root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2c2c2c })));
    }
    if (!c.framed) {
      const cx = model.dims.length * 0.47;
      c.controls.target.set(cx, 0, model.dims.height * 0.2);
      const d = model.dims.span * 1.35;
      c.camera.position.set(cx - d * 0.62, -d * 0.72, d * 0.42);
      c.controls.update();
      c.framed = true;
    }
    c.render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, colorByGroup, showCowl, showCords, JSON.stringify(hidden)]);

  return <div ref={mount} style={{ width: '100%', height: '560px', borderRadius: '8px', overflow: 'hidden', border: '1px solid rgba(44,44,44,0.12)' }} />;
}
