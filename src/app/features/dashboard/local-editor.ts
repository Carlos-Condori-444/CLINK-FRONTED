import Swal from 'sweetalert2';

export interface CampoLocal { clave: string; titulo: string; valor: string; maximo?: number; fecha?: boolean; obligatorio?: boolean; }
export async function editarPresentacion(titulo: string, campos: CampoLocal[]): Promise<Record<string, string> | null> {
  const resultado = await Swal.fire<Record<string, string>>({
    title: titulo,
    html: '<p>Edición local V1: se guarda solo en este navegador. La URL, el alias y la expiración del enlace no cambian en el servidor.</p><div id="campos-locales"></div>',
    showCancelButton: true, confirmButtonText: 'Guardar en este navegador', cancelButtonText: 'Cancelar',
    confirmButtonColor: '#7154ce', focusConfirm: false,
    didOpen: () => {
      const contenedor = Swal.getHtmlContainer()!.querySelector('#campos-locales')!;
      for (const campo of campos) {
        const label = document.createElement('label'); label.textContent = campo.titulo;
        label.htmlFor = `local-${campo.clave}`; label.style.display = 'block';
        const input = document.createElement('input'); input.id = label.htmlFor;
        input.className = 'swal2-input'; input.type = campo.fecha ? 'date' : 'text';
        input.value = campo.valor; input.maxLength = campo.maximo ?? 100;
        input.required = !!campo.obligatorio; input.style.width = '85%';
        contenedor.append(label, input);
      }
      contenedor.querySelector('input')?.focus();
    },
    preConfirm: () => {
      const valor: Record<string, string> = {};
      for (const campo of campos) {
        const input = Swal.getHtmlContainer()!.querySelector<HTMLInputElement>(`#local-${campo.clave}`)!;
        valor[campo.clave] = input.value.trim();
        if (!input.checkValidity() || (campo.obligatorio && !valor[campo.clave]) || valor[campo.clave].length > (campo.maximo ?? 100)) {
          Swal.showValidationMessage(`Revisa el campo ${campo.titulo}.`); return false;
        }
      }
      if (valor['fechaInicio'] && valor['fechaFin'] && valor['fechaFin'] < valor['fechaInicio']) {
        Swal.showValidationMessage('La fecha de fin no puede ser anterior al inicio.'); return false;
      }
      return valor;
    }
  });
  return resultado.isConfirmed ? resultado.value ?? null : null;
}
