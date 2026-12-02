// The ground model provides the surveyed bridge decks. These parts sit along
// their outer edges. Rail profiles and pier caps are representative detailing.
export function addBridgeEdges(builder, start, length, halfWidth, deckY) {
  if (length < 1) return;
  const yaw = Math.atan2(start.dx, start.dz);
  const bays = Math.max(1, Math.ceil((length - 0.4) / 1.9));
  for (const side of [-1, 1]) {
    const offset = side * (halfWidth + 0.24);
    const edgeX = start.x - start.dz * offset;
    const edgeZ = start.z + start.dx * offset;
    const box = (color, at, width, centerY, height, span) =>
      builder.box(color, edgeX + start.dx * at, deckY + centerY,
        edgeZ + start.dz * at, width, height, span, 0, yaw);

    box("#aba79a", length / 2, 0.34, -0.08, 0.34, length);
    box("#d2cdb9", length / 2, 0.36, 0.115, 0.08, length);
    for (const [height, thickness] of [[0.47, 0.042], [0.93, 0.074]]) {
      box("#63766e", length / 2, thickness, height, thickness, length - 0.4);
    }
    for (let i = 0; i <= bays; i++) {
      const at = 0.2 + (length - 0.4) * i / bays;
      const end = i === 0 || i === bays;
      box("#52675e", at, end ? 0.11 : 0.072, 0.54, 0.82, end ? 0.11 : 0.072);
      if (end) {
        box("#b2afa2", at, 0.23, 0.25, 0.26, 0.24);
        box("#c9c8b5", at, 0.14, 0.97, 0.047, 0.14);
      }
    }
  }
}
