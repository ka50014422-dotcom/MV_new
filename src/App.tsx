import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  MapPin,
  Menu,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import {
  SCHOOL_LOCATIONS,
  ZONE_ORDER,
  type SchoolLocation,
} from './data/schoolLocations';
import { SchoolSceneController } from './scene/SchoolScene';
import { SCHOOL_LOGO_URL } from './scene/textures';

interface TimePreset {
  id: string;
  label: string;
  hour: number;
  icon: 'sunrise' | 'sun' | 'sunset' | 'moon';
}

const TIME_PRESETS: TimePreset[] = [
  { id: 'morning', label: 'เช้า', hour: 7.5, icon: 'sunrise' },
  { id: 'day', label: 'กลางวัน', hour: 12.5, icon: 'sun' },
  { id: 'evening', label: 'เย็น', hour: 17.75, icon: 'sunset' },
  { id: 'night', label: 'กลางคืน', hour: 21.0, icon: 'moon' },
];

function formatThaiClock(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getTimePhase(hours: number): { label: string; isNight: boolean; icon: TimePreset['icon'] } {
  if (hours >= 5.5 && hours < 9.5) return { label: 'ยามเช้า', isNight: false, icon: 'sunrise' };
  if (hours >= 9.5 && hours < 16.5) return { label: 'กลางวัน', isNight: false, icon: 'sun' };
  if (hours >= 16.5 && hours < 19.0) return { label: 'ยามเย็น', isNight: false, icon: 'sunset' };
  return { label: 'กลางคืน', isNight: true, icon: 'moon' };
}

function PhaseIcon({ type, className }: { type: TimePreset['icon']; className?: string }) {
  if (type === 'sunrise') return <Sunrise className={className} />;
  if (type === 'sun') return <Sun className={className} />;
  if (type === 'sunset') return <Sunset className={className} />;
  return <Moon className={className} />;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SchoolSceneController | null>(null);
  const labelElsRef = useRef<Record<string, HTMLButtonElement | null>>({});

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [timeOfDay, setTimeOfDay] = useState<number>(11.5);
  const [autoCycle, setAutoCycle] = useState<boolean>(false);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [menuOpen, setMenuOpen] = useState<boolean>(true);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const timePhase = useMemo(() => getTimePhase(timeOfDay), [timeOfDay]);
  const isNightUI = timePhase.isNight;

  const selectedLocation: SchoolLocation | null = useMemo(
    () => SCHOOL_LOCATIONS.find((l) => l.id === selectedId) ?? null,
    [selectedId],
  );

  // Mount Three.js scene once in isolated ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const controller = new SchoolSceneController(
      mount,
      {
        onSelectLocation: (id) => {
          setSelectedId(id);
        },
        onUpdateLabels: (positions) => {
          for (const id in positions) {
            const el = labelElsRef.current[id];
            if (!el) continue;
            const pos = positions[id];
            if (!pos.visible) {
              el.style.opacity = '0';
              el.style.pointerEvents = 'none';
            } else {
              el.style.opacity = '1';
              el.style.pointerEvents = 'auto';
              el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
            }
          }
        },
        onContextLost: () => setContextLost(true),
        onContextRestored: () => setContextLost(false),
      },
      11.5,
    );

    sceneRef.current = controller;

    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Sync time of day into Three.js lighting engine
  useEffect(() => {
    sceneRef.current?.setTimeOfDay(timeOfDay);
  }, [timeOfDay]);

  // Optional smooth auto day/night time progression
  useEffect(() => {
    if (!autoCycle) return;
    let rafId = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      setTimeOfDay((prev) => (prev + dt * 1.15) % 24);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [autoCycle]);

  const handleSelectBuilding = useCallback((id: string | null) => {
    setSelectedId(id);
    sceneRef.current?.focusLocation(id);
  }, []);

  const handleStepBuilding = useCallback(
    (delta: number) => {
      const currentIdx = SCHOOL_LOCATIONS.findIndex((l) => l.id === selectedId);
      const nextIdx =
        currentIdx === -1
          ? 0
          : (currentIdx + delta + SCHOOL_LOCATIONS.length) % SCHOOL_LOCATIONS.length;
      const nextId = SCHOOL_LOCATIONS[nextIdx].id;
      handleSelectBuilding(nextId);
    },
    [selectedId, handleSelectBuilding],
  );

  // Keyboard shortcuts: Escape returns to overview, L toggles labels
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSelectBuilding(null);
      } else if (e.key === 'l' || e.key === 'L') {
        setShowLabels((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectBuilding]);

  // Adaptive solid/semi-opaque panel classes (no backdrop-filter over WebGL)
  const panelSurface = isNightUI
    ? 'bg-[#0f172a]/[0.93] text-slate-100 border-slate-700/80 shadow-[0_12px_32px_rgba(2,6,23,0.55)]'
    : 'bg-white/[0.94] text-slate-800 border-slate-200/90 shadow-[0_12px_30px_rgba(15,23,42,0.14)]';

  const mutedText = isNightUI ? 'text-slate-400' : 'text-slate-500';
  const dividerBorder = isNightUI ? 'border-slate-700/80' : 'border-slate-200/90';

  return (
    <div className="relative w-full h-full overflow-hidden bg-sky-200">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="แผนที่โรงเรียนอนุบาลกาฬสินธุ์แบบ 3 มิติ"
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/90 text-white p-6">
          <div className="max-w-sm rounded-2xl bg-slate-800 border border-slate-700 p-6 text-center">
            <h2 className="font-display text-lg font-semibold mb-2">
              กำลังรีเฟรชการแสดงผล 3 มิติ
            </h2>
            <p className="text-sm text-slate-300">
              กรุณารอสักครู่หรือรีโหลดหน้าเว็บหากภาพไม่กลับมาแสดงผล
            </p>
          </div>
        </div>
      )}

      {/* Floating 3D-Projected Thai Building Labels */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden transition-opacity duration-200 ${
          showLabels ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden={!showLabels}
      >
        {SCHOOL_LOCATIONS.map((loc) => {
          const isActive = selectedId === loc.id;
          return (
            <button
              key={loc.id}
              ref={(el) => {
                labelElsRef.current[loc.id] = el;
              }}
              type="button"
              onClick={() => handleSelectBuilding(loc.id)}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                opacity: 0,
                willChange: 'transform, opacity',
              }}
              className={`group flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                showLabels ? 'pointer-events-auto' : 'pointer-events-none'
              } ${
                isActive
                  ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-[0_6px_18px_rgba(245,158,11,0.42)] z-20'
                  : isNightUI
                    ? 'bg-[#0f172a]/[0.92] text-slate-50 border-slate-600/90 hover:bg-slate-800 hover:border-amber-400/80 shadow-[0_6px_16px_rgba(2,6,23,0.45)]'
                    : 'bg-white/[0.95] text-slate-900 border-slate-200 hover:bg-amber-50 hover:border-amber-400 shadow-[0_6px_16px_rgba(15,23,42,0.16)]'
              }`}
            >
              {/* Cute dual-tone building roof/wall color mark */}
              <span className="flex flex-col w-2.5 h-3.5 rounded-[3px] overflow-hidden shrink-0 border border-black/15">
                <span className="h-1.5 w-full" style={{ backgroundColor: loc.roofColor }} />
                <span className="h-2 w-full" style={{ backgroundColor: loc.wallColor }} />
              </span>
              <span className="font-display text-xs font-semibold whitespace-nowrap leading-none">
                {loc.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Left Sidebar: School Header + Collapsible Building Directory Menu */}
      <aside className="absolute top-4 left-4 z-30 flex flex-col gap-2.5 max-h-[calc(100vh-2rem)]">
        {/* Compact Brand Title Bar + Toggle Controls */}
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors duration-200 ${panelSurface}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200/90 p-1 shadow-xs overflow-hidden">
              <img
                src={SCHOOL_LOGO_URL}
                alt="ตราสัญลักษณ์โรงเรียนอนุบาลกาฬสินธุ์"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm font-bold leading-tight truncate">
                โรงเรียนอนุบาลกาฬสินธุ์
              </h1>
              <p className={`text-[11px] leading-tight truncate mt-0.5 ${mutedText}`}>
                แผนที่โรงเรียน 3 มิติ · อ.เมือง จ.กาฬสินธุ์
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            title={menuOpen ? 'ย่อเมนูอาคาร' : 'เปิดเมนูอาคาร'}
            aria-label={menuOpen ? 'ย่อเมนูอาคาร' : 'เปิดเมนูอาคาร'}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              isNightUI
                ? 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {menuOpen ? <ChevronLeft className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>

        {/* Collapsible Building List Panel */}
        {menuOpen && (
          <nav
            aria-label="รายการอาคารภายในโรงเรียน"
            className={`flex flex-col w-68 rounded-2xl border overflow-hidden transition-colors duration-200 ${panelSurface}`}
          >
            {/* Quick Action Bar: Overview + Toggle Labels */}
            <div className={`flex items-center gap-2 p-2.5 border-b ${dividerBorder}`}>
              <button
                type="button"
                onClick={() => handleSelectBuilding(null)}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-display font-medium transition-colors whitespace-nowrap ${
                  selectedId === null
                    ? 'bg-sky-600 text-white shadow-sm'
                    : isNightUI
                      ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>ภาพรวมโรงเรียน</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLabels((prev) => !prev)}
                title={showLabels ? 'ซ่อนป้ายชื่ออาคาร' : 'แสดงป้ายชื่ออาคาร'}
                aria-label={showLabels ? 'ซ่อนป้ายชื่ออาคาร' : 'แสดงป้ายชื่ออาคาร'}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-display font-medium border transition-colors whitespace-nowrap ${
                  showLabels
                    ? isNightUI
                      ? 'border-sky-500/50 bg-sky-950/60 text-sky-300'
                      : 'border-sky-200 bg-sky-50 text-sky-700'
                    : isNightUI
                      ? 'border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200'
                      : 'border-slate-200 bg-white text-slate-500 hover:text-slate-700'
                }`}
              >
                {showLabels ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                <span>ป้ายชื่อ</span>
              </button>
            </div>

            {/* Grouped Buildings by Zone */}
            <div className="custom-scroll overflow-y-auto max-h-[calc(100vh-12.5rem)] p-2.5 space-y-3">
              {ZONE_ORDER.map((zone) => {
                const items = SCHOOL_LOCATIONS.filter((l) => l.zone === zone.id);
                return (
                  <div key={zone.id}>
                    <div
                      className={`px-2 pb-1 text-[11px] font-display font-semibold tracking-wide ${mutedText}`}
                    >
                      {zone.label}
                    </div>
                    <div className="space-y-1">
                      {items.map((loc) => {
                        const active = selectedId === loc.id;
                        return (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => handleSelectBuilding(loc.id)}
                            className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 ${
                              active
                                ? isNightUI
                                  ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/70'
                                  : 'bg-amber-50 text-amber-950 ring-1 ring-amber-400'
                                : isNightUI
                                  ? 'text-slate-200 hover:bg-slate-800/90'
                                  : 'text-slate-700 hover:bg-slate-100/90'
                            }`}
                          >
                            {/* Miniature roof + wall building swatch */}
                            <span className="flex flex-col w-4 h-5 rounded-[4px] overflow-hidden shrink-0 border border-black/15 shadow-xs">
                              <span
                                className="h-2 w-full"
                                style={{ backgroundColor: loc.roofColor }}
                              />
                              <span
                                className="h-3 w-full"
                                style={{ backgroundColor: loc.wallColor }}
                              />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-display text-xs font-semibold truncate leading-snug">
                                {loc.name}
                              </div>
                              <div className={`text-[11px] truncate ${mutedText}`}>{loc.floors}</div>
                            </div>
                            <ChevronRight
                              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                                active ? 'translate-x-0.5 text-amber-500' : 'opacity-40'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </nav>
        )}
      </aside>

      {/* Right Control Bar: Day / Night Time-of-Day Adjuster */}
      <aside
        aria-label="แถบปรับเวลากลางวันและกลางคืน"
        className={`absolute right-4 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-3 w-[84px] rounded-2xl border py-3.5 px-2 transition-colors duration-200 ${panelSurface}`}
      >
        {/* Current Time & Phase Readout */}
        <div className="flex flex-col items-center text-center">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl mb-1.5 ${
              isNightUI
                ? 'bg-indigo-950 text-amber-300 border border-indigo-700/70'
                : 'bg-amber-50 text-amber-500 border border-amber-200'
            }`}
          >
            <PhaseIcon type={timePhase.icon} className="h-5 w-5" />
          </div>
          <span className="font-display text-sm font-bold tabular-nums leading-none">
            {formatThaiClock(timeOfDay)}
          </span>
          <span className={`text-[11px] mt-1 font-medium ${mutedText}`}>{timePhase.label}</span>
        </div>

        {/* Continuous Vertical Time Slider (00:00 -> 24:00) */}
        <div className="flex flex-col items-center py-1">
          <input
            type="range"
            min={0}
            max={24}
            step={0.05}
            value={timeOfDay}
            aria-label="ปรับช่วงเวลาของวัน (0 ถึง 24 นาฬิกา)"
            onChange={(e) => {
              setAutoCycle(false);
              setTimeOfDay(parseFloat(e.target.value));
            }}
            className="time-slider-vertical"
            style={{
              background:
                'linear-gradient(to top, #0f172a 0%, #1e3a8a 20%, #fb923c 30%, #38bdf8 52%, #fb923c 74%, #1e3a8a 85%, #0f172a 100%)',
            }}
          />
        </div>

        {/* Quick Time Presets */}
        <div className="w-full flex flex-col gap-1">
          {TIME_PRESETS.map((preset) => {
            const isNear = Math.abs(timeOfDay - preset.hour) < 1.1;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setAutoCycle(false);
                  setTimeOfDay(preset.hour);
                }}
                className={`w-full flex items-center justify-center gap-1 rounded-lg py-1.5 px-1 text-[11px] font-display font-medium transition-colors whitespace-nowrap ${
                  isNear
                    ? preset.id === 'night'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-amber-500 text-white'
                    : isNightUI
                      ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <PhaseIcon type={preset.icon} className="h-3 w-3 shrink-0" />
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>

        {/* Play / Pause Auto Time Cycle */}
        <button
          type="button"
          onClick={() => setAutoCycle((prev) => !prev)}
          title={autoCycle ? 'หยุดการเปลี่ยนเวลาอัตโนมัติ' : 'เล่นการเปลี่ยนเวลากลางวัน-กลางคืนอัตโนมัติ'}
          className={`w-full flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-display font-medium transition-colors whitespace-nowrap ${
            autoCycle
              ? 'border-emerald-500 bg-emerald-600 text-white'
              : isNightUI
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          {autoCycle ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          <span>{autoCycle ? 'หยุด' : 'อัตโนมัติ'}</span>
        </button>
      </aside>

      {/* Bottom-Center Selected Building Details Card OR Subtle Controls Hint */}
      {selectedLocation ? (
        <section
          aria-label="รายละเอียดอาคารที่เลือก"
          className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(560px,calc(100vw-2rem))] rounded-2xl border p-4 transition-colors duration-200 ${panelSurface}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex flex-col w-5 h-10 rounded-md overflow-hidden shrink-0 border border-black/15 mt-0.5">
                <span
                  className="h-4 w-full"
                  style={{ backgroundColor: selectedLocation.roofColor }}
                />
                <span
                  className="h-6 w-full"
                  style={{ backgroundColor: selectedLocation.wallColor }}
                />
              </div>

              <div className="min-w-0">
                <div className={`flex items-center gap-1.5 text-xs ${mutedText}`}>
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>{selectedLocation.zoneLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedLocation.floors}</span>
                </div>
                <h2 className="font-display text-base font-bold leading-snug mt-0.5">
                  {selectedLocation.name}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleStepBuilding(-1)}
                title="อาคารก่อนหน้า"
                aria-label="อาคารก่อนหน้า"
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                  isNightUI
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleStepBuilding(1)}
                title="อาคารถัดไป"
                aria-label="อาคารถัดไป"
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                  isNightUI
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleSelectBuilding(null)}
                title="ปิดและกลับมุมมองภาพรวม"
                aria-label="ปิดและกลับมุมมองภาพรวม"
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                  isNightUI
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <p className={`text-sm leading-relaxed mt-2.5 ${isNightUI ? 'text-slate-300' : 'text-slate-600'}`}>
            {selectedLocation.description}
          </p>

          <div className={`mt-3 pt-2.5 border-t flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${dividerBorder} ${mutedText}`}>
            {selectedLocation.highlights.map((item, idx) => (
              <span key={item} className="flex items-center gap-2">
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span className={isNightUI ? 'text-slate-200' : 'text-slate-700'}>{item}</span>
              </span>
            ))}
          </div>
        </section>
      ) : (
        <div
          className={`pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-20 rounded-xl border px-4 py-2 text-xs whitespace-nowrap transition-colors duration-200 ${panelSurface}`}
        >
          <span className={mutedText}>
            ลากเพื่อหมุน 360° · เลื่อนล้อเพื่อซูม · คลิกขวาเพื่อเลื่อนมุมมอง · คลิกป้ายหรืออาคารเพื่อซูมเข้าดู
          </span>
        </div>
      )}
    </div>
  );
}
