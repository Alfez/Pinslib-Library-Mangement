import React, { useState } from 'react';
import { Menu, ChevronRight } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from './ui/sheet';
import { BrandLogo } from './BrandLogo';

export const NavDrawer = ({ items, active, onSelect, title, testPrefix, accent = '#C2410C', open: openProp, onOpenChange, hideTrigger = false }) => {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = onOpenChange ?? setOpenState;
  const current = items.find((i) => i.id === active) || items[0];

  const pick = (id) => {
    onSelect(id);
    setOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="lg:hidden">
      {!hideTrigger && (
      <button data-testid={`${testPrefix}-drawer-open`} onClick={() => setOpen(true)}
        className="w-full flex items-center gap-3 rounded-xl border border-[#E7E2D7] bg-white px-4 py-3 text-left shadow-sm active:scale-[0.99] transition-transform">
        <Menu className="h-5 w-5 shrink-0" style={{ color: accent }} />
        <span className="flex-1 min-w-0">
          <span className="block text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">Section</span>
          <span data-testid={`${testPrefix}-drawer-current`} className="flex items-center gap-2 font-semibold text-[#1E1A15] truncate">{current?.icon} {current?.name}</span>
        </span>
        <ChevronRight className="h-4 w-4 text-[#B3AA98]" />
      </button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" data-testid={`${testPrefix}-drawer`} className="w-[84vw] max-w-xs p-0 bg-[#FBF9F5] flex flex-col">
          <SheetHeader className="p-5 border-b border-[#E7E2D7] text-left">
            <div className="flex items-center gap-3">
              <BrandLogo className="w-9 h-9" />
              <div className="min-w-0">
                <SheetTitle className="font-serif text-lg truncate">{title}</SheetTitle>
                <SheetDescription className="text-xs">Choose a section</SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            {items.map((item) => {
              const on = item.id === active;
              return (
                <button key={item.id} data-testid={`${testPrefix}-drawer-item-${item.id}`} onClick={() => pick(item.id)}
                  className={`w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition-colors ${on ? 'bg-white border border-[#E7E2D7] font-semibold shadow-sm' : 'text-[#575146] hover:bg-white/70'}`}
                  style={on ? { color: accent } : undefined}>
                  {item.icon}
                  <span className="flex-1 text-left">{item.name}</span>
                  {item.badge > 0 && <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">{item.badge}</span>}
                </button>
              );
            })}
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  );
};
