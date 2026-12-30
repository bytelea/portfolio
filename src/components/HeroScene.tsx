import { useEffect, useRef, useState, type CSSProperties } from "react";
import { site } from "../data/site";

const WIDTH = 1600;
const HEIGHT = 533;

const boats = [
  {
    name: "small-rowboat", x: 712, y: 409, width: 81, height: 60,
    waterline: 439, pivotX: 753,
    bob: 3.8, rock: 2.6, bobPeriod: 3.4, drift: 6, driftPeriod: 8.0, phase: 0.3, driftPhase: 1.4,
  },
  {
    name: "covered-rowboat", x: 952, y: 457, width: 144, height: 76,
    waterline: 505, pivotX: 1024,
    bob: 4.8, rock: 3.2, bobPeriod: 4.1, drift: 7, driftPeriod: 9.6, phase: 3.0, driftPhase: 4.2,
  },
];

function placement(boat: (typeof boats)[number]): CSSProperties {
  return {
    left: `${(boat.x / WIDTH) * 100}%`,
    top: `${(boat.y / HEIGHT) * 100}%`,
    width: `${(boat.width / WIDTH) * 100}%`,
    height: `${(boat.height / HEIGHT) * 100}%`,
  };
}

const vertexSource = `#version 300 es
in vec2 a_position;
out vec2 v_uv;
void main() {
  v_uv = vec2((a_position.x + 1.0) * 0.5, (1.0 - a_position.y) * 0.5);
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const fragmentSource = `#version 300 es
precision highp float;
uniform sampler2D u_scene;
uniform sampler2D u_motion;
uniform float u_time;
uniform vec3 u_pointer;
in vec2 v_uv;
out vec4 outColor;

void main() {
  vec2 size = vec2(1600.0, 533.0);
  vec3 packed = texture(u_motion, v_uv).rgb;
  float water = packed.r;
  vec4 original = texture(u_scene, v_uv);
  if (water <= 0.001) {
    outColor = original;
    return;
  }

  vec2 p = v_uv * size;
  float depth = mix(0.75, 1.0, smoothstep(350.0, 533.0, p.y));
  vec2 flow = (packed.gb - 0.5) * 2.0;
  float t = u_time;

  float a = sin(p.y * 0.145 - t * 1.35 + flow.x * 1.6);
  float b = sin(p.y * 0.085 + p.x * 0.014 + t * 0.95 + flow.y * 1.3);
  float c = cos(p.y * 0.190 - p.x * 0.021 - t * 1.55);

  vec2 displacement = vec2(
    a * 3.8 + b * 2.2,
    b * 1.5 + c * 1.0
  );

  vec2 fromPointer = (v_uv - u_pointer.xy) * size;
  float distanceToPointer = length(fromPointer * vec2(0.65, 1.8));
  float influence = exp(-distanceToPointer * distanceToPointer / 18000.0) * u_pointer.z;
  displacement += vec2(
    sin(distanceToPointer * 0.085 - t * 2.2),
    cos(distanceToPointer * 0.070 - t * 1.8) * 0.5
  ) * influence * 1.1;

  vec2 sampleUv = clamp(v_uv + displacement * depth * water / size, vec2(0.0), vec2(1.0));
  float sampleWater = texture(u_motion, sampleUv).r;
  vec4 rippled = texture(u_scene, sampleUv);
  vec3 color = mix(original.rgb, rippled.rgb, water * sampleWater);

  float shimmer = sin(p.y * 0.21 - t * 0.95 + p.x * 0.006 + flow.x)
                * sin(p.x * 0.012 + t * 0.43 + p.y * 0.035);
  color += vec3(shimmer * 0.065 * water * depth);
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load ${src}`));
    image.src = src;
  });
}

export default function HeroScene() {
  const sceneRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boatRefs = useRef<(HTMLImageElement | null)[]>([]);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const scene = sceneRef.current;
    const canvas = canvasRef.current;
    if (!scene || !canvas) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;

    const start = () => {
      stop?.();
      stop = undefined;
      if (reduced.matches) {
        setActive(false);
        return;
      }

      let disposed = false;
      let frame = 0;
      let elapsed = 0;
      let previous = 0;
      let ready = false;
      let visible = true;
      let gl: WebGL2RenderingContext | null = null;
      let program: WebGLProgram | null = null;
      let buffer: WebGLBuffer | null = null;
      const textures: WebGLTexture[] = [];
      const shaders: WebGLShader[] = [];
      let observer: IntersectionObserver | undefined;
      const pointer = { x: 0.5, y: 0.8, strength: 0 };
      const targetPointer = { x: 0.5, y: 0.8, strength: 0 };
      const stage = scene.parentElement ?? scene;

      const pause = () => {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        previous = 0;
      };

      let render: (now: number) => void = () => {};

      const sync = () => {
        if (disposed || !ready) return;
        if (visible && !document.hidden && !reduced.matches) {
          if (!frame) frame = requestAnimationFrame(render);
        } else {
          pause();
        }
      };

      const fail = () => {
        ready = false;
        pause();
        if (!disposed) setActive(false);
      };

      const onLost = (event: Event) => {
        event.preventDefault();
        fail();
      };

      const onPointerMove = (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        const rect = scene.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        targetPointer.x = (event.clientX - rect.left) / rect.width;
        targetPointer.y = (event.clientY - rect.top) / rect.height;
        targetPointer.strength = 1;
      };
      const onPointerLeave = () => {
        targetPointer.strength = 0;
      };

      const cleanup = () => {
        disposed = true;
        pause();
        observer?.disconnect();
        document.removeEventListener("visibilitychange", sync);
        stage.removeEventListener("pointermove", onPointerMove);
        stage.removeEventListener("pointerleave", onPointerLeave);
        canvas.removeEventListener("webglcontextlost", onLost);
        if (gl) {
          textures.forEach((texture) => gl?.deleteTexture(texture));
          shaders.forEach((shader) => gl?.deleteShader(shader));
          if (buffer) gl.deleteBuffer(buffer);
          if (program) gl.deleteProgram(program);
        }
        boatRefs.current.forEach((boat) => {
          if (boat) boat.style.transform = "";
        });
        setActive(false);
      };
      stop = cleanup;

      try {
        gl = canvas.getContext("webgl2", {
          alpha: false,
          antialias: false,
          depth: false,
          preserveDrawingBuffer: true,
          powerPreference: "low-power",
        });
      } catch {
        gl = null;
      }
      if (!gl || gl.isContextLost()) return;
      const context = gl;
      canvas.addEventListener("webglcontextlost", onLost);

      const initialize = async () => {
        const [base, motion, ...images] = await Promise.all([
          loadImage(site.hero.image),
          loadImage("/dubrovnik/water-motion.png"),
          ...boats.flatMap((boat) => [
            loadImage(`/dubrovnik/${boat.name}-water.png`),
            loadImage(`/dubrovnik/${boat.name}.png`),
          ]),
        ]);
        if (disposed || context.isContextLost()) return;

        const clean = document.createElement("canvas");
        clean.width = WIDTH;
        clean.height = HEIGHT;
        const painter = clean.getContext("2d");
        if (!painter) throw new Error("Canvas unavailable");
        painter.drawImage(base, 0, 0, WIDTH, HEIGHT);
        boats.forEach((boat, index) => {
          const patch = images[index * 2];
          if (!patch) throw new Error("Water patch unavailable");
          painter.drawImage(patch, boat.x, boat.y, boat.width, boat.height);
        });

        const compile = (type: number, source: string) => {
          const shader = context.createShader(type);
          if (!shader) throw new Error("Shader unavailable");
          shaders.push(shader);
          context.shaderSource(shader, source);
          context.compileShader(shader);
          if (!context.getShaderParameter(shader, context.COMPILE_STATUS)) {
            throw new Error(context.getShaderInfoLog(shader) || "Shader compilation failed");
          }
          return shader;
        };

        program = context.createProgram();
        if (!program) throw new Error("Program unavailable");
        context.attachShader(program, compile(context.VERTEX_SHADER, vertexSource));
        context.attachShader(program, compile(context.FRAGMENT_SHADER, fragmentSource));
        context.linkProgram(program);
        if (!context.getProgramParameter(program, context.LINK_STATUS)) {
          throw new Error(context.getProgramInfoLog(program) || "Program linking failed");
        }
        context.useProgram(program);

        buffer = context.createBuffer();
        context.bindBuffer(context.ARRAY_BUFFER, buffer);
        context.bufferData(context.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), context.STATIC_DRAW);
        const position = context.getAttribLocation(program, "a_position");
        context.enableVertexAttribArray(position);
        context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0);

        [clean, motion].forEach((source, index) => {
          const texture = context.createTexture();
          if (!texture) throw new Error("Texture unavailable");
          textures.push(texture);
          context.activeTexture(context.TEXTURE0 + index);
          context.bindTexture(context.TEXTURE_2D, texture);
          context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
          context.texImage2D(context.TEXTURE_2D, 0, context.RGBA, context.RGBA, context.UNSIGNED_BYTE, source);
          context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_S, context.CLAMP_TO_EDGE);
          context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
          context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR);
          context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MAG_FILTER, context.LINEAR);
        });
        context.uniform1i(context.getUniformLocation(program, "u_scene"), 0);
        context.uniform1i(context.getUniformLocation(program, "u_motion"), 1);
        const timeLocation = context.getUniformLocation(program, "u_time");
        const pointerLocation = context.getUniformLocation(program, "u_pointer");

        const draw = (dt: number) => {
          const t = elapsed;
          const smoothing = 1 - Math.exp(-dt * 3);
          pointer.x += (targetPointer.x - pointer.x) * smoothing;
          pointer.y += (targetPointer.y - pointer.y) * smoothing;
          pointer.strength += (targetPointer.strength - pointer.strength) * smoothing;

          context.viewport(0, 0, canvas.width, canvas.height);
          context.uniform1f(timeLocation, t);
          context.uniform3f(pointerLocation, pointer.x, pointer.y, pointer.strength);
          context.drawArrays(context.TRIANGLES, 0, 3);

          boats.forEach((boat, index) => {
            const element = boatRefs.current[index];
            if (!element) return;
            const tau = Math.PI * 2;
            const wave = tau * t / boat.bobPeriod + boat.phase;
            const drift = Math.sin(tau * t / boat.driftPeriod + boat.driftPhase) * boat.drift;
            const bob = Math.sin(wave) * boat.bob;
            const rock = Math.sin(wave + 0.45) * boat.rock;
            element.style.transform =
              `translate(${(drift / boat.width) * 100}%, ${(bob / boat.height) * 100}%) rotate(${rock}deg)`;
          });
        };

        render = (now: number) => {
          frame = 0;
          if (disposed || !ready) return;
          if (!visible || document.hidden || reduced.matches) {
            previous = 0;
            return;
          }
          const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0;
          previous = now;
          elapsed += dt;
          draw(dt);
          frame = requestAnimationFrame(render);
        };

        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        draw(0);
        ready = true;
        setActive(true);

        if ("IntersectionObserver" in window) {
          observer = new IntersectionObserver((entries) => {
            const entry = entries[0];
            if (entry) visible = entry.isIntersecting;
            sync();
          });
          observer.observe(stage);
        }
        document.addEventListener("visibilitychange", sync);
        stage.addEventListener("pointermove", onPointerMove);
        stage.addEventListener("pointerleave", onPointerLeave);
        sync();
      };

      initialize().catch(fail);
    };

    const onPreferenceChange = () => start();
    reduced.addEventListener("change", onPreferenceChange);
    start();

    return () => {
      reduced.removeEventListener("change", onPreferenceChange);
      stop?.();
    };
  }, []);

  return (
    <div ref={sceneRef} className={`hero-scene${active ? " is-active" : ""}`}>
      <img className="hero-image" src={site.hero.image} alt={site.hero.imageAlt} />
      <div className="hero-motion" aria-hidden="true">
        <canvas ref={canvasRef} className="hero-water" width={WIDTH} height={HEIGHT} />
        {boats.map((boat, index) => (
          <div key={boat.name} className="hero-boat" style={placement(boat)}>
            <img
              ref={(element) => { boatRefs.current[index] = element; }}
              src={`/dubrovnik/${boat.name}.png`}
              alt=""
              draggable={false}
              style={{
                transformOrigin:
                  `${((boat.pivotX - boat.x) / boat.width) * 100}% ${((boat.waterline - boat.y) / boat.height) * 100}%`,
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
