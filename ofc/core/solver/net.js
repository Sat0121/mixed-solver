import { boardFeatures, FEATURE_COUNT } from "./features.js";
let net = null;
let netVersion = "";
function compileNet(weights) {
  if (weights.mean.length !== FEATURE_COUNT && weights.mean.length !== FEATURE_COUNT - 1) throw new Error(`\u7279\u5FB4\u91CF\u306E\u6570\u304C\u5408\u3044\u307E\u305B\u3093\uFF08${weights.mean.length} / ${FEATURE_COUNT}\uFF09`);
  const nIn = weights.mean.length;
  const m = {
    mean: Float32Array.from(weights.mean),
    std: Float32Array.from(weights.std, (s) => s > 1e-6 ? s : 1),
    layers: weights.layers.map((l) => ({ w: l.w.map((r) => Float32Array.from(r)), b: Float32Array.from(l.b) }))
  };
  return (b, deckJokers = 0) => {
    const f = boardFeatures(b, deckJokers);
    let x = new Float32Array(nIn);
    for (let i = 0; i < nIn; i++) x[i] = (f[i] - m.mean[i]) / m.std[i];
    for (let li = 0; li < m.layers.length; li++) {
      const { w, b: bias } = m.layers[li];
      const y = new Float32Array(w.length);
      for (let o = 0; o < w.length; o++) {
        let s = bias[o];
        const row = w[o];
        for (let i = 0; i < row.length; i++) s += row[i] * x[i];
        y[o] = li < m.layers.length - 1 ? s > 0 ? s : 0.01 * s : s;
      }
      x = y;
    }
    return x[0];
  };
}
function setNet(weights) {
  net = weights ? compileNet(weights) : null;
  netVersion = weights?.version ?? "";
}
const hasNet = () => net !== null;
function netValue(b, deckJokers = 0) {
  if (!net) throw new Error("\u5B66\u7FD2\u30E2\u30C7\u30EB\u304C\u8AAD\u307F\u8FBC\u307E\u308C\u3066\u3044\u307E\u305B\u3093");
  return net(b, deckJokers);
}
export {
  compileNet,
  hasNet,
  netValue,
  netVersion,
  setNet
};
