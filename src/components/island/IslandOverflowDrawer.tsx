import React from "react";
import { motion } from "motion/react";
import type { PluginConfig, PluginId } from "../../types/plugins";
import type { getContentMotionProps } from "../../utils/motionPresets";
import { PluginIcon } from "../PluginIcon";

interface IslandOverflowDrawerProps {
  overflowBarPlugins: PluginConfig[];
  contentMotion: ReturnType<typeof getContentMotionProps>;
  setExpandedInnerEl: (el: HTMLDivElement | null) => void;
  onSelectPlugin: (pluginId: PluginId) => void;
  iconData: Omit<React.ComponentProps<typeof PluginIcon>, "id" | "isHighlighted">;
}

export const IslandOverflowDrawer: React.FC<IslandOverflowDrawerProps> = ({
  overflowBarPlugins,
  contentMotion,
  setExpandedInnerEl,
  onSelectPlugin,
  iconData,
}) => {
  return (
    <motion.div
      key="wdi-overflow-drawer"
      ref={setExpandedInnerEl}
      initial={contentMotion.initial}
      animate={contentMotion.animate}
      transition={contentMotion.transition}
      className="px-3.5 pb-3 pt-1"
    >
      <div className="mb-2 h-px w-full bg-black/10 dark:bg-white/10" />
      <div className="grid grid-cols-4 gap-1.5">
        {overflowBarPlugins.map((plugin) => (
          <button
            key={plugin.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectPlugin(plugin.id);
            }}
            className="group flex flex-col items-center justify-center gap-1 rounded-xl border border-black/8 bg-black/[0.03] px-1.5 py-2 text-center transition hover:bg-black/[0.08] dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.1] cursor-pointer"
          >
            <PluginIcon id={plugin.id} isHighlighted={false} {...iconData} />
            <span className="line-clamp-1 w-full text-[8.5px] font-semibold leading-tight opacity-85">
              {plugin.label}
            </span>
          </button>
        ))}
      </div>
    </motion.div>
  );
};
