type Props = {
  children: React.ReactNode;
  className?: string;
};

/**
 * iPhone 15 Pro-ramme. Innholdet (`children`) fyller *hele* skjermen fra
 * øverste til nederste kant. Status-bar og home-indicator håndteres av
 * selve `children` (via `<StatusBar />` og `<HomeIndicator />`) slik at
 * fargene matcher app-innholdet — akkurat som ekte iOS.
 */
export default function IPhoneMockup({
  children,
  className = "",
}: Props) {
  return (
    <div className={`relative mx-auto ${className}`}>
      {/* Warm ambient glow behind the phone */}
      <div className="absolute -inset-16 rounded-full bg-gradient-to-br from-blush-400/25 via-amber-300/20 to-rose-300/25 blur-3xl pointer-events-none" />

      {/* Device frame — iPhone 15 Pro titanium */}
      <div className="relative bg-gradient-to-b from-[#2a2a2e] to-[#1a1a1c] rounded-[3rem] p-[13px] shadow-[0_50px_100px_-20px_rgba(40,10,0,0.55),0_0_40px_-10px_rgba(255,107,82,0.2)] ring-1 ring-white/[0.08]">
        {/* Side buttons — left */}
        <div className="absolute -left-[2.5px] top-[17%] w-[2.5px] h-[5.5%] bg-[#3a3a3e] rounded-l-sm" />
        <div className="absolute -left-[2.5px] top-[25%] w-[2.5px] h-[9%] bg-[#3a3a3e] rounded-l-sm" />
        <div className="absolute -left-[2.5px] top-[36%] w-[2.5px] h-[9%] bg-[#3a3a3e] rounded-l-sm" />
        {/* Side button — right (power) */}
        <div className="absolute -right-[2.5px] top-[24%] w-[2.5px] h-[12%] bg-[#3a3a3e] rounded-r-sm" />

        {/* Screen */}
        <div
          className="relative bg-[#0f1117] rounded-[2.4rem] overflow-hidden"
          style={{ aspectRatio: "393 / 852" }}
        >
          {/* App content — dekker hele skjermen */}
          <div className="absolute inset-0 overflow-hidden">
            {children}
          </div>

          {/* Dynamic Island — fysisk hardware, alltid synlig */}
          <div className="absolute top-[1.1%] left-1/2 -translate-x-1/2 z-30 w-[27%] h-[3.3%] bg-black rounded-full" />
        </div>
      </div>
    </div>
  );
}

/**
 * Home indicator (iPhone bunn-stripe). Brukes inne i hver "skjerm-komponent"
 * slik at fargen kan tilpasses bakgrunnen.
 */
export function HomeIndicator({ theme }: { theme: "light" | "dark" }) {
  return (
    <div
      className={`pointer-events-none absolute bottom-[0.7%] left-1/2 z-30 h-[0.5%] w-[35%] -translate-x-1/2 rounded-full ${
        theme === "light" ? "bg-white/75" : "bg-black/55"
      }`}
    />
  );
}

/**
 * Felles iOS-status-bar. Brukes inne i hver "skjerm-komponent" (LockScreen,
 * MessagesThread) slik at fargen kan tilpasses bakgrunnen — akkurat som
 * iOS' status-bar-stil ("light-content" vs "dark-content").
 */
export function StatusBar({ theme }: { theme: "light" | "dark" }) {
  const iconColor = theme === "light" ? "text-white" : "text-black";
  const stroke = theme === "light" ? 0.4 : 0.3;
  return (
    <div
      className={`pointer-events-none absolute left-0 right-0 top-0 z-20 flex h-[5.6%] items-end justify-between px-[7.5%] ${iconColor}`}
    >
      <span className="text-[11px] font-semibold leading-none">9:41</span>
      <div className="flex items-center gap-[3px]">
        <svg width="16" height="12" viewBox="0 0 16 12" fill="none">
          <rect x="0" y="8" width="3" height="4" rx="0.7" fill="currentColor" />
          <rect x="4.5" y="5.5" width="3" height="6.5" rx="0.7" fill="currentColor" />
          <rect x="9" y="2.5" width="3" height="9.5" rx="0.7" fill="currentColor" />
          <rect x="13" y="0" width="3" height="12" rx="0.7" fill="currentColor" />
        </svg>
        <svg width="15" height="11" viewBox="0 0 15 11" fill="none">
          <path d="M7.5 10.5a1.2 1.2 0 100-2.4 1.2 1.2 0 000 2.4z" fill="currentColor" />
          <path d="M4.5 7.5a4.2 4.2 0 016 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M1.8 4.8a7.5 7.5 0 0111.4 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        <svg width="26" height="12" viewBox="0 0 26 12" fill="none">
          <rect x="0.5" y="0.5" width="22" height="11" rx="2.5" stroke="currentColor" strokeOpacity={stroke} />
          <rect x="24" y="3.5" width="1.5" height="5" rx="0.7" fill="currentColor" fillOpacity={stroke} />
          <rect x="2" y="2" width="19" height="8" rx="1.5" fill="currentColor" />
        </svg>
      </div>
    </div>
  );
}
