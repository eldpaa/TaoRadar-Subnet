import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

interface MobileSidebarDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

export function MobileSidebarDrawer({
  open,
  onOpenChange,
  children,
}: MobileSidebarDrawerProps) {
  const reducedMotion = useReducedMotion();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal forceMount>
        <AnimatePresence>
          {open && (
            <Dialog.Overlay key="drawer-overlay" asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reducedMotion ? 0.1 : 0.22 }}
                className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs lg:hidden"
              />
            </Dialog.Overlay>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {open && (
            <Dialog.Content key="drawer-panel" asChild forceMount>
              <motion.aside
                aria-label="Mobile navigation drawer"
                initial={reducedMotion ? { opacity: 0 } : { x: "-100%" }}
                animate={reducedMotion ? { opacity: 1 } : { x: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { x: "-100%" }}
                transition={
                  reducedMotion
                    ? { duration: 0.12 }
                    : { duration: 0.32, ease: [0.32, 0.72, 0, 1] }
                }
                className="fixed top-0 bottom-0 left-0 z-50 w-[272px] max-w-[85vw] border-r border-[var(--border-card)] bg-card lg:hidden"
              >
                <Dialog.Title className="sr-only">Waskita navigation</Dialog.Title>
                <Dialog.Description className="sr-only">
                  Switch dashboard sections or select Bittensor subnets
                </Dialog.Description>
                {children}
              </motion.aside>
            </Dialog.Content>
          )}
        </AnimatePresence>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
