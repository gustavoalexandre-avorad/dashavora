export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <div className="grid h-7 w-7 place-items-center rounded-md bg-primary text-primary-foreground">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M4 18V10M10 18V6M16 18v-5M22 18H2" />
        </svg>
      </div>
      <span className="text-[15px] font-semibold tracking-tight">Clinilytics</span>
    </div>
  );
}
