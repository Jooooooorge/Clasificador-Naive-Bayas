export function dividirEstratificado(
  datos: any[][],
  porcentaje: number,
  claseObjetivo: number
): { train: any[][]; test: any[][] } {

  // cada llave es el nombre de una clase y su valor es un arreglo de filas que pertenecen a esa clase
  const grupos = new Map<string, any[][]>();

  // Recorremos cada fila del dataset para agruparla según su clase
  for (const fila of datos) {
    // Obtenemos el nombre de la clase según si está en la primera o última columna
    const clase = claseObjetivo === 1 ? fila[fila.length - 1] : fila[0];

    // Si la clase no existe aún en el mapa, la inicializamos con un arreglo vacío
    if (!grupos.has(clase)) grupos.set(clase, []);

    // Agregamos la fila al grupo correspondiente a su clase
    grupos.get(clase)!.push(fila);
  }

  // Arreglos que acumularán las filas de todas las clases para train y test
  const train: any[][] = [];
  const test: any[][] = [];

  // Procesamos cada grupo de clase de forma independiente
  for (const [, filas] of grupos) {
    // Mezclamos aleatoriamente las filas 
    filas.sort(() => Math.random() - 0.5);

    // Calculamos cuántas filas de este grupo van a entrenamiento según el porcentaje
    const limite = Math.floor(filas.length * (porcentaje / 100));

    // Las primeras filas van a entrenamiento
    train.push(...filas.slice(0, limite));

    // El resto de las filas van a prueba
    test.push(...filas.slice(limite));
  }

  return { train, test };
}