import { useEffect, useMemo, useRef, useState } from "react";
import { site } from "./data/site";

type Theme = "light" | "dark";

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof document === "undefined") return "light";
    return document.documentElement.classList.contains("dark") ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(theme);
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);

  return {
    theme,
    toggle: () => setTheme((current) => (current === "dark" ? "light" : "dark")),
  };
}

function NameMark() {
  const full = `${site.name}.`;
  const short = site.initials;
  const [text, setText] = useState(full);
  const [shortMode, setShortMode] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    let cancelled = false;
    let timer = 0;

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        timer = window.setTimeout(resolve, ms);
      });

    const type = async (value: string, step: number) => {
      for (let i = 1; i <= value.length; i += 1) {
        if (cancelled) return;
        setText(value.slice(0, i));
        await wait(step);
      }
    };

    const erase = async (value: string, step: number) => {
      for (let i = value.length - 1; i >= 0; i -= 1) {
        if (cancelled) return;
        setText(value.slice(0, i));
        await wait(step);
      }
    };

    const loop = async () => {
      while (!cancelled) {
        setShortMode(false);
        setText(full);
        await wait(1800);
        await erase(full, 38);
        setShortMode(true);
        await type(short, 70);
        await wait(1500);
        await erase(short, 70);
        setShortMode(false);
        await type(full, 42);
      }
    };

    void loop();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [full, short]);

  return (
    <h1 className="hero-name">
      <span className="sr-only">{full}</span>
      <span aria-hidden="true" style={{ fontStyle: shortMode ? "normal" : "italic" }}>
        {text}
        <span className="hero-caret" />
      </span>
    </h1>
  );
}

const organisationLinks: Record<string, string> = {
  "SAP": "https://www.sap.com/uk/index.html",
  "Trace": "https://traceclips.com",
  "Infobip": "https://www.infobip.com",
  "Notion": "https://www.notion.com/en-gb",
  "Hackathon Hub": "https://hackathonhub.eu",
  "Rewriting the Code": "https://rewritingthecode.org",
  "NASA Space Apps": "https://www.spaceappschallenge.org",
  "Dell": "https://www.dell.com",
  "Technological University Dublin": "https://www.tudublin.ie",
  "TU Dublin": "https://www.tudublin.ie",
  "Rathmines College FET": "https://www.rathminescollege.ie",
};

const organisationPattern = new RegExp(
  `\\b(${Object.keys(organisationLinks).sort((a, b) => b.length - a.length).join("|")})\\b`,
  "g",
);

function LinkedText({ text }: { text: string }) {
  return (
    <>
      {text.split(organisationPattern).map((part, index) =>
        Object.hasOwn(organisationLinks, part) ? (
          <a key={index} className="organisation-link" href={organisationLinks[part]} target="_blank" rel="noreferrer">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  );
}

function formatClock(date: Date) {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: site.map.timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
  const zone =
    new Intl.DateTimeFormat("en-IE", {
      timeZone: site.map.timeZone,
      timeZoneName: "short",
    })
      .formatToParts(date)
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const label =
    zone === "GMT+1" || zone === "IST" ? "IST" : zone === "GMT" || zone === "GMT+0" ? "GMT" : zone;
  return `${time} ${label}`;
}

function lngToX(lng: number, zoom: number) {
  return ((lng + 180) / 360) * 2 ** zoom;
}

function latToY(lat: number, zoom: number) {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** zoom;
}

function xToLng(x: number, zoom: number) {
  return (x / 2 ** zoom) * 360 - 180;
}

function yToLat(y: number, zoom: number) {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** zoom;
  return (180 / Math.PI) * Math.atan(Math.sinh(n));
}

function MapCard() {
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; y: number; lat: number; lng: number } | null>(null);
  const [size, setSize] = useState({ width: 320, height: 320 });
  const [zoom, setZoom] = useState(13);
  const [center, setCenter] = useState({ lat: site.map.lat, lng: site.map.lng });
  const [clock, setClock] = useState(() => formatClock(new Date()));
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setClock(formatClock(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);

  const tiles = useMemo(() => {
    const tile = 256;
    const scale = tile;
    const cx = lngToX(center.lng, zoom) * scale;
    const cy = latToY(center.lat, zoom) * scale;
    const left = cx - size.width / 2;
    const top = cy - size.height / 2;
    const minX = Math.floor(left / tile) - 1;
    const maxX = Math.floor((left + size.width) / tile) + 1;
    const minY = Math.floor(top / tile) - 1;
    const maxY = Math.floor((top + size.height) / tile) + 1;
    const max = 2 ** zoom;
    const items = [];
    for (let y = minY; y <= maxY; y += 1) {
      if (y < 0 || y >= max) continue;
      for (let x = minX; x <= maxX; x += 1) {
        const wrapped = ((x % max) + max) % max;
        items.push({
          key: `${zoom}-${wrapped}-${y}-${x}`,
          src: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${y}.png`,
          left: x * tile - left,
          top: y * tile - top,
        });
      }
    }
    const pinX = lngToX(site.map.lng, zoom) * scale - left;
    const pinY = latToY(site.map.lat, zoom) * scale - top;
    return { items, pinX, pinY };
  }, [center, size, zoom]);

  const coords = `${Math.abs(site.map.lat).toFixed(2)}°${site.map.lat >= 0 ? "N" : "S"} ${Math.abs(site.map.lng).toFixed(2)}°${site.map.lng >= 0 ? "E" : "W"}`;

  return (
    <article
      ref={ref}
      className={`map-card${dragging ? " dragging" : ""}`}
      aria-label="Map of Dublin"
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest("a")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, lat: center.lat, lng: center.lng };
        setDragging(true);
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        const dx = event.clientX - drag.current.x;
        const dy = event.clientY - drag.current.y;
        const nextLng = xToLng(lngToX(drag.current.lng, zoom) - dx / 256, zoom);
        const nextLat = yToLat(latToY(drag.current.lat, zoom) - dy / 256, zoom);
        setCenter({ lat: nextLat, lng: nextLng });
      }}
      onPointerUp={() => {
        drag.current = null;
        setDragging(false);
      }}
      onDoubleClick={() => {
        setCenter({ lat: site.map.lat, lng: site.map.lng });
        setZoom(13);
      }}
      onWheel={(event) => {
        event.preventDefault();
        setZoom((value) => Math.min(16, Math.max(11, value + (event.deltaY > 0 ? -1 : 1))));
      }}
    >
      <div className="map-tiles">
        {tiles.items.map((tile) => (
          <img key={tile.key} src={tile.src} alt="" draggable={false} style={{ left: tile.left, top: tile.top }} />
        ))}
      </div>
      <div className="map-sheen" />
      <div className="map-vignette" />
      <div className="map-coords">{coords}</div>
      <div className="map-pin-wrap" style={{ left: tiles.pinX, top: tiles.pinY }}>
        <span className="map-pin-label">{site.map.place}</span>
        <span className="map-pin" />
      </div>
      <div className="map-foot">
        <div className="map-place">
          <strong>{site.map.city}</strong>
          <span>{clock}</span>
        </div>
        <a className="map-osm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
      </div>
    </article>
  );
}

function MusicCard() {
  const albums = site.now.albums;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const current = albums[index] ?? albums[0];

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";
    audio.setAttribute("playsinline", "true");
    audioRef.current = audio;
    const onEnded = () => setPlaying(false);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.pause();
      audio.removeEventListener("ended", onEnded);
      audioRef.current = null;
    };
  }, []);

  const stopPreview = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    setPlaying(false);
  };

  const playPreview = (albumIndex: number) => {
    const album = albums[albumIndex];
    const audio = audioRef.current;
    if (!album || !audio) return;

    setIndex(albumIndex);

    if (playing && index === albumIndex) {
      stopPreview();
      return;
    }

    audio.pause();
    audio.src = album.previewUrl;
    const attempt = audio.play();
    setPlaying(true);
    void attempt.catch(() => setPlaying(false));
  };

  const step = (delta: number) => {
    stopPreview();
    setIndex((value) => (value + delta + albums.length) % albums.length);
  };

  return (
    <article className="music-card">
      <div className="music-blur" style={{ backgroundImage: `url(${current.cover})` }} />
      <div className="music-scrim" />
      <div className="music-body">
        <div className="music-head">
          <p>{site.now.label}</p>
          <div>
            <button className="chevron" type="button" aria-label="Previous album" onClick={() => step(-1)}>
              ‹
            </button>
            <button className="chevron" type="button" aria-label="Next album" onClick={() => step(1)}>
              ›
            </button>
          </div>
        </div>
        <div className="now-main">
          <button
            className={`now-cover-btn${playing ? " is-playing" : ""}`}
            type="button"
            aria-label={playing ? `Pause preview of ${current.track}` : `Play preview of ${current.track}`}
            onClick={() => playPreview(index)}
          >
            <img className="now-cover" src={current.cover} alt="" />
            <span className="cover-state" aria-hidden="true">
              {playing ? "❚❚" : "▶"}
            </span>
          </button>
          <div>
            <p className="now-album">{current.album}</p>
            <p className="now-artist">
              {current.artist} · {current.track}
            </p>
            <a className="apple-link" href={current.appleMusicUrl} target="_blank" rel="noreferrer">
              Open in Apple Music
            </a>
          </div>
        </div>
        <div className="album-strip">
          {albums.map((album, albumIndex) => {
            const active = albumIndex === index;
            const isPlaying = active && playing;
            return (
              <button
                key={album.artist}
                className={`album-btn${isPlaying ? " is-playing" : ""}`}
                type="button"
                aria-pressed={active}
                aria-label={`${isPlaying ? "Pause" : "Play"} preview of ${album.track} from ${album.album}`}
                onClick={() => playPreview(albumIndex)}
              >
                <span className="album-cover-wrap">
                  <img src={album.cover} alt="" />
                  <span className="cover-state" aria-hidden="true">
                    {isPlaying ? "❚❚" : "▶"}
                  </span>
                </span>
                <span>{album.short}</span>
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
}

export default function App() {
  const { theme, toggle } = useTheme();
  const [openProject, setOpenProject] = useState<(typeof site.projects)[number] | null>(null);

  useEffect(() => {
    if (!openProject) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenProject(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openProject]);

  const scrollTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div className="page" id="home">
      <div className="paper-grain" aria-hidden="true" />
      <header className="topbar">
        <nav className="topbar-inner" aria-label="Main navigation">
          <button className="theme-toggle" type="button" onClick={toggle} aria-label="Toggle dark mode">
            {theme === "dark" ? "light." : "dark."}
          </button>
        </nav>
      </header>

      <section className="hero" aria-label={site.hero.caption}>
        <div className="hero-stage">
          <img className="hero-image" src={site.hero.image} alt={site.hero.imageAlt} />
          <div className="hero-topfade" />
          <div className="hero-fade" />
        </div>
        <div className="hero-copy">
          <p className="hero-caption">{site.hero.caption}</p>
          <p className="hero-credit">{site.hero.credit}</p>
        </div>
      </section>

      <main className="shell">
        <header className="intro">
          {site.photo ? (
            <img className="portrait" src={site.photo} alt={site.photoAlt} />
          ) : (
            <div className="portrait portrait-fallback" aria-hidden="true">
              LS
            </div>
          )}
          <div className="intro-copy">
            <NameMark />
            <p className="headline">
              <LinkedText text={site.headline} /> at <em><LinkedText text={site.headlineOrg} /></em>
            </p>
            <div className="intro-links">
              <a className="hero-link" href="#projects">
                Projects ↗
              </a>
              <a className="icon-link" href={site.github} target="_blank" rel="noreferrer" aria-label="GitHub">
                GitHub
              </a>
              <a className="icon-link" href={site.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
                LinkedIn
              </a>
            </div>
          </div>
        </header>

        <section className="band" id="about">
          <p className="band-label">About</p>
          <div>
            <div className="about-grid">
              {site.about.map((paragraph) => (
                <p key={paragraph}><LinkedText text={paragraph} /></p>
              ))}
            </div>
            <p className="skills">{site.skills.join(" · ")}</p>
          </div>
        </section>

        <section className="band" id="experience">
          <p className="band-label">Experience</p>
          <div>
            {site.experience.map((item) => (
              <div className="exp-row" key={`${item.org}-${item.role}`}>
                <div>
                  <p className="exp-org"><LinkedText text={item.org} /></p>
                  <p className="exp-role"><LinkedText text={item.role} /></p>
                </div>
                <p className="exp-meta">{item.dates}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="band" id="community">
          <p className="band-label">Community</p>
          <div>
            {site.community.map((item) => (
              <div className="exp-row" key={`${item.org}-${item.role}`}>
                <div>
                  <p className="exp-org"><LinkedText text={item.org} /></p>
                  <p className="exp-role"><LinkedText text={item.role} /></p>
                </div>
                <p className="exp-meta">{item.dates}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="band" id="education">
          <p className="band-label">Education</p>
          <div>
            {site.education.map((item) => (
              <div className="exp-row" key={`${item.org}-${item.role}`}>
                <div>
                  <p className="exp-org"><LinkedText text={item.org} /></p>
                  <p className="exp-role"><LinkedText text={item.role} /></p>
                </div>
                <p className="exp-meta">{item.dates}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="band" id="languages">
          <p className="band-label">Languages</p>
          <div>
            {site.languages.map((item) => (
              <div className="exp-row" key={item.name}>
                <div>
                  <p className="exp-org">{item.name}</p>
                </div>
                <p className="exp-meta">{item.level}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="band" id="now">
          <p className="band-label">Now</p>
          <div className="now-grid">
            <MusicCard />
            <MapCard />
          </div>
          <div className="lately">
            {site.lately.map((item) => (
              <div className="exp-row" key={item.label}>
                <div>
                  <p className="exp-org">{item.value}</p>
                  <p className="exp-role">{item.detail}</p>
                </div>
                <p className="exp-meta">{item.label}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="band" id="projects">
          <p className="band-label">Projects</p>
          <div className="project-grid">
            {site.projects.map((project) => (
              <button
                className="project-tile"
                type="button"
                key={project.title}
                onClick={() => setOpenProject(project)}
              >
                <div className="project-face">
                  <h2>{project.title}</h2>
                </div>
              </button>
            ))}
            <a className="github-tile" href={site.github} target="_blank" rel="noreferrer">
              <em>More on GitHub</em>
            </a>
          </div>
        </section>

        <footer className="footer">
          <div>
            <a className="footer-mark" href="#home">
              {site.initials}
            </a>
            <p className="footer-copy">
              © {new Date().getFullYear()} {site.name}
            </p>
          </div>
          <div className="footer-actions">
            <a className="hero-link" href={`mailto:${site.email}`}>
              Send an email
            </a>
            <button type="button" onClick={scrollTop}>
              Back to top
            </button>
          </div>
        </footer>
      </main>

      {openProject ? (
        <div className="dialog-backdrop" onClick={() => setOpenProject(null)}>
          <div
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="project-title">{openProject.title}</h2>
            <p>{openProject.description}</p>
            <div className="dialog-links">
              {"overview" in openProject && openProject.overview ? (
                <a className="hero-link" href={openProject.overview} target="_blank" rel="noreferrer">
                  Read overview
                </a>
              ) : null}
              {"live" in openProject && openProject.live ? (
                <a className="hero-link" href={openProject.live} target="_blank" rel="noreferrer">
                  Live app
                </a>
              ) : null}
              <button className="hero-link" type="button" onClick={() => setOpenProject(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
