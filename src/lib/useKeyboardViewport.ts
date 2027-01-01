import { useEffect, useState } from 'react';

export interface KeyboardViewport {
  open: boolean;
  inset: number; // Distancia desde abajo del todo hasta el borde superior del teclado
  height: number; // Alto visible por encima del teclado
}

const CLOSED: KeyboardViewport = { open: false, inset: 0, height: 0 };

// Teclado del móvil a partir de visualViewport. En iOS el teclado no cambia innerHeight: encoge la
// zona visible y además puede desplazar la página hacia arriba (offsetTop). Los dos efectos se restan
// para colocar encima del teclado algo con position: fixed sin que se vaya de más hacia arriba.
export function useKeyboardViewport(enabled: boolean): KeyboardViewport {
  const [state, setState] = useState<KeyboardViewport>(CLOSED);

  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!enabled || !vv) {
      setState(CLOSED);
      return;
    }
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Con zoom de pellizco la zona visible también encoge: eso no es el teclado
        const zoomed = Math.abs((vv.scale ?? 1) - 1) > 0.01;
        const keyboard = !zoomed && window.innerHeight - vv.height > 120;
        if (!keyboard) {
          setState((s) => (s.open ? CLOSED : s));
          return;
        }
        const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        const height = Math.round(vv.height);
        setState((s) => (s.open && s.inset === inset && s.height === height ? s : { open: true, inset, height }));
      });
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, [enabled]);

  return state;
}
