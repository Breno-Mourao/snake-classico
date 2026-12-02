/**
 * @file Tela cheia do aparelho (só o celular ocupa o monitor).
 * Em navegadores ou molduras que não permitem, o recurso fica oculto.
 */

/**
 * @param {HTMLElement} element  elemento que vai para tela cheia
 */
export function createFullscreen(element) {
  const available = !!(element.requestFullscreen && document.fullscreenEnabled);

  return Object.freeze({
    available,
    isActive: () => !!document.fullscreenElement,
    toggle() {
      if (!available) return;
      try {
        if (document.fullscreenElement) document.exitFullscreen();
        else element.requestFullscreen({ navigationUI: 'hide' })?.catch(() => {});
      } catch {
        /* recusado pelo navegador: nada a fazer */
      }
    }
  });
}
