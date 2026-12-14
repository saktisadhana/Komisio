import * as T from "three";
export function paintScene(container) {
  const view = container.querySelector(".sculpt");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!context) return () => {};
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 2.5, -2.5, 0.01, 100);
  camera.position.z = 15;
  const group = new T.Group();
  scene.add(group, new T.HemisphereLight(0xfffaff, 0x8e74fe, 1.75));
  for (const [x, y, z, c, i] of [
    [-4, 7, 5, 0xfff4eb, 2.6],
    [4, 3, -4, 0x94e3ff, 4],
    [2, -4, 3, 0xffa8cd, 1.2],
  ]) {
    const light = new T.DirectionalLight(c, i);
    light.position.set(x, y, z);
    scene.add(light);
  }
  function mesh(shape, c, parent = group) {
    const n = new T.Mesh(
      shape,
      new T.MeshPhongMaterial({ color: c, specular: 0xffffff, shininess: 52 }),
    );
    parent.add(n);
    return n;
  }
  const point = ([x, y, z]) => new T.Vector3(x, y, z);
  function ribbon(points, c, r) {
    const curve = new T.CatmullRomCurve3(points.map(point));
    const geo = new T.TubeGeometry(curve, 140, r, 18);
    mesh(geo, c);
    for (const p of [points[0], points.at(-1)])
      mesh(new T.SphereGeometry(r, 24, 18), c).position.copy(point(p));
  }
  ribbon(
    [
      [-6, -3, -1],
      [-4, -1.3, -1],
      [-2.6, 0.9, -1],
      [-1.1, 1.3, -1],
      [-0.8, 0.3, -0.6],
      [-1.45, -1.42, 1],
      [-0.2, -1.53, 1],
      [2, 0.8, -1],
      [4.4, 0.66, -2],
      [6, -2, -2],
    ],
    0x9860ff,
    0.53,
  );
  ribbon(
    [
      [-4.8, -2.6, 0],
      [-2.05, -0.94, 1.5],
      [-1.8, 0.42, 1],
      [-2.95, 0.43, 1],
      [-3.45, -0.79, 0.75],
      [-2.15, -1.85, -1],
      [0.9, -3.5, 0],
    ],
    0xff774d,
    0.25,
  );
  ribbon(
    [
      [0.1, -3.3, 0],
      [2, -0.64, 1.2],
      [3.6, -0.17, 0.9],
      [3.85, -1.38, 0.5],
      [3.01, -1.7, -0.4],
      [2.76, 0.05, -0.6],
      [4, 1.5, 0],
      [6.4, 0.85, 0],
    ],
    0x33d1ce,
    0.31,
  );
  const pen = new T.Group();
  group.add(pen);
  pen.rotation.z = -0.78;
  pen.rotation.y = 0.1;
  pen.position.set(0.26, 0.61, 2.5);
  function part(y, a, b, h, c) {
    mesh(new T.CylinderGeometry(a, b, h, 48), c, pen).position.y = y;
  }
  part(0.1, 0.28, 0.28, 4.3, 0xfffaff);
  part(-1.95, 0.29, 0.29, 0.25, 0x26204c);
  part(-2.4, 0.276, 0.065, 0.66, 0xffb12f);
  part(-2.79, 0.066, 0.026, 0.14, 0x171233);
  part(0.97, 0.285, 0.285, 0.07, 0x5633ca);
  part(1.14, 0.285, 0.285, 0.07, 0x5633ca);
  const dots = [];
  for (const [x, y, z, r, c] of [
    [-4.5, 1, 0, 0.34, 0xffca3c],
    [-1.6, 2.27, 0.8, 0.17, 0xffabbd],
    [1.55, -1.88, 2, 0.35, 0xffab43],
    [4.78, -1.15, 1, 0.49, 0xfc7eb1],
    [2.85, 1.8, 1, 0.23, 0xc7b6ff],
    [-0.54, -0.3, 1, 0.15, 0xff5b9e],
  ]) {
    const n = mesh(new T.SphereGeometry(r, 36, 24), c);
    n.position.set(x, y, z);
    dots.push([n, y]);
  }
  const star = new T.Shape();
  star.moveTo(0, 0.42);
  star.quadraticCurveTo(0.04, 0.05, 0.4, 0);
  star.quadraticCurveTo(0.05, -0.04, 0, -0.42);
  star.quadraticCurveTo(-0.04, -0.05, -0.4, 0);
  star.quadraticCurveTo(-0.05, 0.04, 0, 0.42);
  for (const [x, y, r] of [
    [-3.4, 1.7, 0.74],
    [2.1, 0.54, 1],
    [-4.6, -0.43, 0.46],
    [4.4, 1.86, 0.6],
  ]) {
    const n = mesh(
      new T.ExtrudeGeometry(star, {
        depth: 0.14,
        bevelSize: 0.025,
        bevelThickness: 0.04,
      }),
      0xffed99,
    );
    n.scale.setScalar(r);
    n.position.set(x, y, 3);
    dots.push([n, y]);
  }
  let x = 0,
    y = 0,
    last = 0,
    raf = 0,
    visible = true;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  function frame(t = 0) {
    if (!visible) return;
    if (!reduce.matches) raf = requestAnimationFrame(frame);
    if (t && t - last < 33) return;
    last = t;
    group.rotation.y += (x * 0.22 - group.rotation.y) * 0.09;
    group.rotation.x += (y * 0.18 - group.rotation.x) * 0.09;
    pen.position.y = 0.61 + 0.1 * Math.sin(t * 0.0016);
    dots.forEach(([n, h], j) => {
      n.position.y = h + Math.sin(0.0014 * t + j) * 0.12;
      n.rotation.y = Math.sin(0.001 * t + j) * 0.35;
    });
    renderer.render(scene, camera);
  }
  function resize() {
    const w = view.clientWidth,
      h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    // Keep the pen tip visible in a narrow hero without distorting the scene.
    camera.top = Math.max(2.5, (2.95 * h) / w);
    camera.bottom = -camera.top;
    camera.left = (-camera.top * w) / h;
    camera.right = -camera.left;
    camera.updateProjectionMatrix();
    frameOnce();
  }
  function frameOnce() {
    cancelAnimationFrame(raf);
    frame();
  }
  reduce.addEventListener("change", frameOnce);
  const observer = new ResizeObserver(resize);
  observer.observe(view);
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    frameOnce();
  });
  io.observe(view);
  container.onpointermove = (e) => {
    const r = container.getBoundingClientRect();
    x = (2 * (e.clientX - r.left)) / r.width - 1;
    y = (2 * (e.clientY - r.top)) / r.height - 1;
  };
  container.onpointerleave = () => {
    x = y = 0;
  };
  view.append(canvas);
  resize();
  return () => {
    cancelAnimationFrame(raf);
    reduce.removeEventListener("change", frameOnce);
    observer.disconnect();
    io.disconnect();
    scene.traverse((n) => {
      n.geometry?.dispose();
      n.material?.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
