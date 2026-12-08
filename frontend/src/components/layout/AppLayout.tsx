import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { SampleDataBanner } from "../common/SampleDataBanner";
import { StellaDrawer } from "../ai/StellaDrawer";

export const AppLayout: React.FC = () => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [stellaOpen, setStellaOpen] = useState(false);

  return (
    <div className="min-h-screen bg-cream-100">
      <Sidebar openMobile={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="lg:pl-64 flex flex-col min-h-screen">
        <Header
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenStella={() => setStellaOpen(true)}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          <SampleDataBanner />
          <Outlet />
        </main>
      </div>
      <StellaDrawer open={stellaOpen} onClose={() => setStellaOpen(false)} />
    </div>
  );
};
