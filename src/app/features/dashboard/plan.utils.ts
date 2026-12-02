import Swal from 'sweetalert2';

export function mostrarUpgrade(funcion: string): void {
  void Swal.fire({
    icon: 'info', title: 'Cambia a Premium',
    text: `${funcion} es exclusivo del plan Premium. Para mejorar tu plan, solicita el cambio al administrador.`,
    confirmButtonText: 'Entendido', confirmButtonColor: '#7154ce'
  });
}

export function descargarArchivo(archivo: Blob, nombre: string): void {
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url; enlace.download = nombre; enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
