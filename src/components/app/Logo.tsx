import logo from "@/assets/avora-logo.png.asset.json";

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <img src={logo.url} alt="Logo Ávora" width={36} height={36} className="h-9 w-9 shrink-0 rounded-md object-contain" />
      <span className="whitespace-nowrap text-[15px] font-semibold">Dash Ávora</span>
    </div>
  );
}
