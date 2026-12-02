/* Unsaved-changes guard: page forms report whether they are dirty, and the shell asks
   "Discard changes?" before the sidebar, Quick Create, search or notifications navigate away. */
import { useEffect } from 'react';

let dirty = false;
export const isDirty = () => dirty;

export function useDirtyGuard(isFormDirty: boolean) {
  useEffect(() => {
    dirty = isFormDirty;
    const onUnload = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', onUnload);
    return () => { window.removeEventListener('beforeunload', onUnload); dirty = false; };
  }, [isFormDirty]);
}

/** Leaving on purpose (Discard confirmed, after Save): stop guarding. */
export const clearDirty = () => { dirty = false; };
