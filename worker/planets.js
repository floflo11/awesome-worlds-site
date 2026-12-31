// Wraps each top world's picture around a globe that sways slowly, so the picture stays in view. Without WebGL the round picture stays.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*1.12;gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;varying vec2 v;uniform sampler2D t;uniform float s,has,hue;
vec3 hsl(float h,float l){return l+.2*cos(6.2831*(h/360.+vec3(0.,.67,.33)));}
float n(vec3 p){return sin(p.x*3.1+sin(p.y*4.3))*sin(p.y*3.7+sin(p.z*2.9))*sin(p.z*3.3+sin(p.x*5.1));}
void main(){float r=length(v);vec3 L=normalize(vec3(-.55,.6,.62));
if(r>1.){float g=pow(max(0.,1.-(r-1.)/.12),3.)*.55*smoothstep(-.9,.7,dot(normalize(v),L.xy));gl_FragColor=vec4(vec3(.62,.8,1.)*g,g);return;}
vec3 q=vec3(v,sqrt(1.-r*r));float c=.94,d=.342;vec3 p=vec3(q.x*c+q.y*d,q.y*c-q.x*d,q.z);
float lon=atan(p.x,p.z)/3.14159+s,lat=asin(clamp(p.y,-1.,1.))/3.14159+.5;
float u=abs(mod(lon,2.)-1.);vec3 col;
if(has>.5)col=texture2D(t,vec2(u,1.-lat)).rgb;
else{float a=lon*3.14159;vec3 w=vec3(sin(a)*cos((lat-.5)*3.14),p.y,cos(a)*cos((lat-.5)*3.14));float f=n(w*1.3)+.5*n(w*2.9)+.25*n(w*6.1);col=mix(hsl(hue,.27),hsl(hue+50.,.6),smoothstep(-.35,.45,f));}
float k=dot(q,L);col*=.16+1.08*smoothstep(-.25,.9,k);
col+=vec3(.45,.68,1.)*pow(1.-q.z,3.)*.75*smoothstep(-.3,.8,k);
gl_FragColor=vec4(col,1.)*smoothstep(1.,.985,r)+vec4(vec3(.62,.8,1.)*.3,.3)*(1.-smoothstep(1.,.985,r));}`;
  document.querySelectorAll('.globe').forEach((el, i) => {
    const img = el.querySelector('img');
    const start = () => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl', { premultipliedAlpha: true, antialias: false });
      if (!gl) return;
      const pr = gl.createProgram();
      for (const [k, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
        const sh = gl.createShader(k); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(pr, sh);
      }
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const at = (n) => gl.getUniformLocation(pr, n);
      const has = img && img.naturalWidth > 0;
      if (has) {
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); } catch { return; }
        for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      }
      gl.uniform1f(at('has'), has ? 1 : 0); gl.uniform1f(at('hue'), Number(el.dataset.hue));
      const spin = at('s');
      let seen = true;
      const draw = (ms) => {
        const px = Math.min(1100, Math.round(c.clientWidth * Math.min(devicePixelRatio, 2)));
        if (px && c.width !== px) { c.width = c.height = px; gl.viewport(0, 0, px, px); }
        gl.uniform1f(spin, 0.5 + (still ? 0 : 0.28 * Math.sin(ms / 9000 + i * 2)));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (seen && !still) requestAnimationFrame(draw);
      };
      el.append(c); el.classList.add('live');
      if (still) { new ResizeObserver(() => draw(0)).observe(c); return; }
      requestAnimationFrame(draw);
      new IntersectionObserver(([e]) => { if (e.isIntersecting && !seen) { seen = true; requestAnimationFrame(draw); } else seen = e.isIntersecting; }).observe(el);
    };
    if (!img || img.complete) start(); else { img.addEventListener('load', start); img.addEventListener('error', start); }
  });
})();
