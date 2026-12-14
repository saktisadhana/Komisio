// Native, editable layers at the two reference viewport sizes.
async function build(model) {
  const page = figma.currentPage;
  const startX = Math.max(0, ...page.children.map((n) => n.x + n.width)) + 180;
  const images = model.art.map(
    (encoded) => figma.createImage(figma.base64Decode(encoded)).hash,
  );
  const available = (await figma.listAvailableFontsAsync()).map(
    (x) => x.fontName,
  );
  const family = available.some((x) => x.family === "Plus Jakarta Sans")
    ? "Plus Jakarta Sans"
    : "Inter";
  const fonts = {};
  for (const [weight, style] of Object.entries({
    400: "Regular",
    500: "Medium",
    600: "SemiBold",
    700: "Bold",
    800: "ExtraBold",
  })) {
    fonts[weight] = available.find(
      (f) => f.family === family && f.style.replace(/ /g, "") === style,
    ) || { family, style: "Regular" };
    await figma.loadFontAsync(fonts[weight]);
  }
  function paint(c) {
    if (!c) return [];
    const [r, g, b, alpha = 1] = c;
    return [
      {
        type: "SOLID",
        color: { r: r / 255, g: g / 255, b: b / 255 },
        opacity: alpha,
      },
    ];
  }
  let pending = [],
    frames = {};
  function layer(d, parent) {
    let n;
    if (d.text) {
      n = figma.createText();
      n.fontName = fonts[d.weight];
      n.fontSize = d.size;
      n.letterSpacing = { unit: "PIXELS", value: d.spacing };
      n.lineHeight = { unit: "PIXELS", value: d.h };
      n.characters = d.text;
      n.fills = paint(d.color);
      if (n.width > d.w + 1) n.fontSize = (d.size * d.w) / n.width;
    } else if (d.svg) {
      n = figma.createNodeFromSvg(d.svg);
    } else {
      n = figma.createFrame();
      n.clipsContent = !!d.clip;
      n.fills = paint(d.bg);
      n.cornerRadius = d.radius || 0;
      if (d.stroke) {
        n.strokes = paint(d.stroke);
        n.strokeWeight = 1;
        n.strokeAlign = "INSIDE";
      }
      if (d.pic != null)
        n.fills = [
          { type: "IMAGE", imageHash: images[d.pic], scaleMode: "FILL" },
        ];
    }
    if (!d.text) n.resize(d.w, d.h);
    n.name = d.label || d.text || "Layer";
    parent.appendChild(n);
    n.x = d.x;
    n.y = d.y;
    if (d.to) pending.push([n, d.to]);
    for (const c of d.children || []) layer(c, n);
    return n;
  }
  let y = 120;
  for (const group of model.groups) {
    let x = startX,
      max = 0;
    for (const d of group) {
      frames[d.key] = layer(Object.assign({}, d, { x, y }), page);
      max = Math.max(max, d.h);
      x += d.w + 110;
    }
    y += max + 150;
  }
  let count = 0;
  for (const [n, key] of pending) {
    if (!frames[key]) continue;
    await n.setReactionsAsync([
      {
        trigger: { type: "ON_CLICK" },
        actions: [
          {
            type: "NODE",
            navigation: "NAVIGATE",
            destinationId: frames[key].id,
            transition: null,
          },
        ],
      },
    ]);
    count++;
  }
  figma.viewport.scrollAndZoomIntoView([frames["Djelajah"]]);
  figma.closePlugin(
    Object.keys(frames).length + " layar dan " + count + " tautan dibuat.",
  );
}
build(MODEL).catch((error) => figma.closePlugin(String(error)));
