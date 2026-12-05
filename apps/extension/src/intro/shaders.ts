/** GLSL for the intro. Kept beside the renderer so tuning a look stays local. */
const QROT = `vec3 qrot(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`;
const COMMON = `
uniform mat4 uView; uniform mat4 uProj; uniform vec3 uEye;
uniform vec3 uFog; uniform float uDark; uniform float uBeam; uniform float uBeamEnd; uniform float uSlitGlow; uniform float uRing;
const vec3 MARKER = vec3(0.847, 0.941, 0.416);
const vec3 KEY = normalize(vec3(-0.45, 0.85, 0.55));
float beamLight(vec3 w){ float r2 = dot(w.yz, w.yz); return uBeam * exp(-r2*7.0) * smoothstep(uBeamEnd+0.05, uBeamEnd-0.2, w.x) * step(0.0, w.x); }
uniform float uFogScale;
// Fog distances scale with how far back the camera sits (narrow screens dolly back to fit the bench).
vec3 fogged(vec3 c, vec3 w){ float d = length(w - uEye) / max(uFogScale, 1.0); return mix(c, uFog, smoothstep(mix(7.0, 6.0, uDark), mix(17.0, 15.0, uDark), d)); }
`;

export const PAPER_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec2 aUV;
layout(location=3) in vec3 iPos; layout(location=4) in vec4 iQuat; layout(location=5) in vec3 iScale; layout(location=6) in vec4 iData;
${COMMON}
${QROT}
out vec3 vWorld; out vec3 vNormal; out vec2 vUV; out vec4 vData;
void main(){
  vec3 p = qrot(iQuat, aPos * iScale) + iPos;
  vWorld = p; vNormal = qrot(iQuat, aNormal); vUV = aUV; vData = iData;
  gl_Position = uProj * uView * vec4(p, 1.0);
}`;

export const PAPER_FS = `#version 300 es
precision highp float;
${COMMON}
uniform sampler2D uAtlas; uniform float uBrief;
in vec3 vWorld; in vec3 vNormal; in vec2 vUV; in vec4 vData;
out vec4 outColor;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
void main(){
  float tile = vData.x;
  vec3 paper = vec3(0.988, 0.988, 0.972);
  vec3 base = paper;
  bool face = vUV.x >= 0.0 && tile >= 0.0;
  if (vUV.x < -1.5) base = paper * 0.8;
  else if (face) {
    vec2 cell = vec2(mod(tile, 4.0), floor(tile / 4.0));
    vec3 tex = texture(uAtlas, (cell + vec2(vUV.x, 1.0 - vUV.y)) / 4.0).rgb;
    float reveal = tile > 14.5 ? smoothstep(1.0 - vUV.y - 0.12, 1.0 - vUV.y, uBrief * 1.15) : 1.0;
    base = mix(paper, tex, reveal);
  }
  // Dissolve like paper fibres coming apart.
  vec2 nuv = (vUV.x < 0.0 ? vWorld.xy * 3.0 : vUV * vec2(15.0, 8.0)) + tile * 7.13;
  float n = noise(nuv) * 0.65 + noise(nuv * 3.1) * 0.35;
  if (tile < -2.5) {
    vec3 lit = MARKER * uSlitGlow * (0.55 + 0.9 * exp(-pow(vWorld.y * 1.6, 2.0)));
    outColor = vec4(mix(uFog, lit + uFog, uSlitGlow), 1.0);
    return;
  }
  // vData.z: the slip is leaving — it falls back into the room rather than breaking apart.
  vec3 N = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float diff = max(dot(N, KEY), 0.0);
  vec3 sky = mix(vec3(1.0, 1.0, 0.97), vec3(0.30, 0.40, 0.34), uDark);
  vec3 ground = mix(vec3(0.82, 0.84, 0.78), vec3(0.07, 0.12, 0.09), uDark);
  vec3 ambient = mix(ground, sky, N.y * 0.5 + 0.5) * mix(0.9, 0.34, uDark);
  float fill = max(dot(N, normalize(uEye - vWorld)), 0.0) * mix(0.0, 0.32, uDark);
  vec3 c = base * (ambient + diff * mix(0.3, 0.95, uDark) + fill);
  // Paper catches edge light in the darkroom, so slips read as thin physical sheets.
  float rim = pow(1.0 - max(dot(N, normalize(uEye - vWorld)), 0.0), 3.0);
  c += mix(vec3(1.0), MARKER, 0.25) * rim * uDark * 0.32;
  float marker = smoothstep(0.2, 0.42, base.g - base.b) * (face ? 1.0 : 0.0);
  c += MARKER * marker * vData.w * 1.25;
  c += MARKER * beamLight(vWorld) * 1.6 * (0.35 + 0.65 * max(dot(N, vec3(-1.0, 0.0, 0.0)), 0.0));
  // Light spilling around the slit on the wall face.
  if (tile < -0.5) {
    float r = length(vWorld.yz * vec2(0.32, 1.0));
    c += MARKER * uSlitGlow * exp(-r * r * 5.0) * 0.6;
    // The shock ring: light spreading across the wall as the beam threads the gap.
    if (uRing > 0.0) {
      float rr = length(vWorld.yz);
      float front = uRing * 2.4;
      c += MARKER * exp(-pow((rr - front) * 7.0, 2.0)) * (1.0 - uRing) * 0.85;
    }
  }
  c = mix(c, uFog, smoothstep(0.0, 1.0, vData.z));
  outColor = vec4(fogged(c, vWorld), 1.0);
}`;

export const LENS_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
${COMMON}
${QROT}
uniform vec3 uLensPos; uniform vec4 uLensQuat;
out vec3 vWorld; out vec3 vNormal;
void main(){
  vec3 p = qrot(uLensQuat, aPos) + uLensPos;
  vWorld = p; vNormal = qrot(uLensQuat, aNormal);
  gl_Position = uProj * uView * vec4(p, 1.0);
}`;

export const RIM_FS = `#version 300 es
precision highp float;
${COMMON}
uniform float uRimGlow;
in vec3 vWorld; in vec3 vNormal; out vec4 outColor;
void main(){
  vec3 N = normalize(vNormal); vec3 V = normalize(uEye - vWorld);
  vec3 forest = vec3(0.114, 0.208, 0.157);
  float diff = max(dot(N, KEY), 0.0);
  float spec = pow(max(dot(N, normalize(KEY + V)), 0.0), 60.0);
  vec3 c = forest * (0.35 + 0.9 * diff) + vec3(0.9) * spec * 0.6;
  c += MARKER * uRimGlow * (0.6 + 0.8 * pow(1.0 - abs(dot(N, V)), 2.0));
  outColor = vec4(fogged(c, vWorld), 1.0);
}`;

export const GLASS_FS = `#version 300 es
precision highp float;
${COMMON}
uniform sampler2D uScene; uniform vec2 uRes; uniform vec2 uLensScreen; uniform float uObserve;
in vec3 vWorld; in vec3 vNormal; out vec4 outColor;
void main(){
  vec3 N = normalize(vNormal); vec3 V = normalize(uEye - vWorld);
  if (dot(N, V) < 0.0) N = -N;
  vec3 nv = (uView * vec4(N, 0.0)).xyz;
  vec2 uv = gl_FragCoord.xy / uRes;
  // Magnify toward the lens centre and bend by the surface normal.
  vec2 toCentre = uv - uLensScreen;
  vec2 off = -nv.xy * 0.055 * vec2(uRes.y / uRes.x, 1.0) - toCentre * 0.22;
  vec3 col;
  col.r = texture(uScene, uv + off * 1.06).r;
  col.g = texture(uScene, uv + off).g;
  col.b = texture(uScene, uv + off * 0.94).b;
  // Observation: inside the glass, what repeats stands out and the rest quietens.
  float m = smoothstep(0.12, 0.32, col.g - col.b) * smoothstep(0.35, 0.7, col.g);
  float grey = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 quiet = mix(col, vec3(grey) * 0.86 + uFog * 0.08, 0.55);
  col = mix(col, mix(quiet, col + MARKER * 0.35, m), uObserve);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float spec = pow(max(dot(N, normalize(KEY + V)), 0.0), 140.0);
  col = col * vec3(0.965, 1.0, 0.975) + vec3(1.0) * (fres * 0.35 + spec * 0.85);
  outColor = vec4(col, 1.0);
}`;

export const BEAM_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
${COMMON}
uniform float uRadius; uniform float uStart;
out vec3 vWorld; out vec3 vNormal; out float vAlong;
void main(){
  vec3 p = vec3(mix(uStart, uBeamEnd, aPos.x), aPos.y * uRadius, aPos.z * uRadius);
  vWorld = p; vNormal = aNormal; vAlong = aPos.x;
  gl_Position = uProj * uView * vec4(p, 1.0);
}`;

export const BEAM_FS = `#version 300 es
precision highp float;
${COMMON}
uniform float uPow; uniform float uIntensity;
in vec3 vWorld; in vec3 vNormal; in float vAlong; out vec4 outColor;
void main(){
  vec3 V = normalize(uEye - vWorld);
  float ndv = abs(dot(normalize(vNormal), V));
  float head = smoothstep(0.0, 0.04, vAlong) * (1.0 + 1.5 * smoothstep(0.9, 1.0, vAlong) * (1.0 - smoothstep(0.98, 1.0, vAlong)));
  float a = pow(ndv, uPow) * uIntensity * uBeam * head;
  outColor = vec4(MARKER * a, 1.0);
}`;

export const QUAD_VS = `#version 300 es
layout(location=0) in vec2 aPos; out vec2 vUV;
void main(){ vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

export const BRIGHT_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; in vec2 vUV; out vec4 outColor;
void main(){
  vec3 c = texture(uTex, vUV).rgb;
  float w = smoothstep(0.12, 0.38, c.g - c.b) * smoothstep(0.55, 0.95, c.g);
  outColor = vec4(c * w, 1.0);
}`;

export const BLUR_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uStep; in vec2 vUV; out vec4 outColor;
void main(){
  vec3 c = texture(uTex, vUV).rgb * 0.227;
  c += (texture(uTex, vUV + uStep * 1.385).rgb + texture(uTex, vUV - uStep * 1.385).rgb) * 0.316;
  c += (texture(uTex, vUV + uStep * 3.231).rgb + texture(uTex, vUV - uStep * 3.231).rgb) * 0.070;
  outColor = vec4(c, 1.0);
}`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene; uniform sampler2D uBloom; uniform sampler2D uStreak; uniform float uDark; uniform float uTime; uniform vec2 uRes; uniform float uFlare;
in vec2 vUV; out vec4 outColor;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 c = texture(uScene, vUV).rgb + texture(uBloom, vUV).rgb * 1.1;
  // Anamorphic streak: a horizontal smear of the brightest light, faintly blue at its tips.
  vec3 streak = texture(uStreak, vUV).rgb;
  c += streak * uFlare * mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 1.0, 0.85), 0.6) * 2.6;
  vec2 q = (vUV - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  c *= mix(1.0, 1.0 - smoothstep(0.45, 1.25, length(q)) * 0.6, uDark);
  c += (hash(vUV * uRes + fract(uTime) * 91.0) - 0.5) * mix(0.018, 0.03, uDark);
  outColor = vec4(c, 1.0);
}`;
