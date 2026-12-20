import React, { useState } from "react";
import { Settings as SettingsIcon } from "lucide-react";
import AzanSettingsModal from "@/components/prayer/AzanSettingsModal";

/**
 * Minimal Salah Header (Settings Trigger)
 */
export default function TawfiqHeader({
  onOpenSettings,
  className = "",
}) {
  const [isInternalModalOpen, setIsInternalModalOpen] = useState(false);
  const [modalInitialTab, setModalInitialTab] = useState("location");

  const handleOpenSettings = (initialTab = "location") => {
    setModalInitialTab(initialTab);
    if (typeof onOpenSettings === "function") {
      onOpenSettings(initialTab);
    } else {
      setIsInternalModalOpen(true);
    }
  };

  return (
    <header className={`w-full select-none pt-1 pb-0.5 ${className}`}>
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={() => handleOpenSettings("location")}
          className="w-[38px] h-[38px] sm:w-[40px] sm:h-[40px] rounded-full bg-white hover:bg-[#F2ECE1] border border-[#DDD7CD] hover:border-[#134D37] text-[#143E2C] flex items-center justify-center shadow-2xs hover:shadow-xs active:scale-95 transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#134D37]/30 cursor-pointer"
          aria-label="Open settings"
          title="Settings & Preferences"
        >
          <SettingsIcon size={18} className="text-[#143E2C] stroke-[2.1] hover:rotate-45 transition-transform duration-300" />
        </button>
      </div>

      {isInternalModalOpen && (
        <AzanSettingsModal
          isOpen={isInternalModalOpen}
          onClose={() => setIsInternalModalOpen(false)}
          initialTab={modalInitialTab}
        />
      )}
    </header>
  );
}
