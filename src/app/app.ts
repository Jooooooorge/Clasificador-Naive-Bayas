import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import Papa from 'papaparse';
interface matrizConfusion {
  ID: number;
  ValorReal: string;
  ValorPredicho: string;
  precision: boolean;
  recall: boolean;
  resultado: 'TP' | 'TN' | 'FP' | 'FN';
}

@Component({
  selector: 'app-root',
  imports: [FormsModule, ReactiveFormsModule, CommonModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  Intervalos: number = 0;
  claseObjetivo: number = 0; // 0 para la primera columna, 1 para la ultima columna
  archivoExterno: boolean = false; // Variable para controlar si se cargó un archivo externo o no

  // Dataset original sin procesar, se asigna al cargar el archivo
  rawData1: string[][] = [];
  rawData2: string[][] = [];

  // Manejar el estado de carga de los archivos
  file1Status: number = 0; // 0 para no cargado, 1 para cargado correctamente, 2 para error
  file2Status: number = 0; // 0 para no cargado, 1 para cargado correctamente, 2 para error

  // Variables para almacenar mensajes de error específicos para cada archivo
  errorMessage1: string = '';
  errorMessage2: string = '';

  private fb = inject(FormBuilder);
  formulario = this.fb.group({
    porcentajeEntrenamiento: ['', [Validators.required]],
    intervaloDiscretizacion: ['', [Validators.required]],
  });

  // =============================================================================
  //  =====================  VALIDACIÓN Y CARGA DE DATASETS ======================
  // =============================================================================
  // Función que se ejecuta al seleccionar un archivo para obtener el objeto File y almacenarlo en la variable global
  onFileSelected(event: Event, fileId: 1 | 2) {
    const target = event.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      const file = target.files[0];
      console.log(`Archivo ${fileId} cargado en memoria:`, file.name);
      // Pasamos el archivo directamente en lugar de usar una variable global
      this.loadFile(file, fileId);
    }
  }

  // Función para procesar el archivo CSV, mapearlo, validar su formato y vacíos
  loadFile(file: File, fileId: 1 | 2) {
    if (!file) {
      console.error('No se ha seleccionado ningún archivo.');
      return;
    }
    Papa.parse(file, {
      header: false, // Asumimos que el csv no tiene header
      skipEmptyLines: true,
      complete: (results) => {
        let data = results.data as string[][];

        // Verificamos si la primera fila contiene números para determinar si hay header o no
        if (data.length > 0) {
          const firstRow = data[0];
          const firstRowHasNumber = firstRow.some(
            (val) => val && val.trim() !== '' && !isNaN(Number(val)),
          );
          if (firstRowHasNumber) {
            // Si hay numeros en la primera fila, no hay header
            // Entonces creamos un header generico Columna N, Columna N + 1, etc
            const basicHeader = firstRow.map((_, index) => `Columna ${index + 1}`);
            data.unshift(basicHeader);
          }
        }

        // Validamos y Asignamos el resultado a la variable global
        if (this.validateFile(data, file, fileId)) {
          console.log('Archivo', file.name, 'valido');
          // Validar primer archivo
          if (fileId === 1) {
            this.rawData1 = data;
            this.file1Status = 1; // Archivo cargado correctamente
            this.errorMessage1 = ''; // Limpiar mensaje de error
            console.log('Archivo parseado', this.rawData1);
          } else if (fileId === 2) {
            this.rawData2 = data;
            this.file2Status = 1; // Archivo cargado correctamente
            this.errorMessage2 = ''; // Limpiar mensaje de error
            console.log('Archivo parseado 2', this.rawData2);
            console.log('Matriz discretizada 2:', this.obtenerMatrizDiscretizada(2));
          }
        } else {
          if (fileId === 1) {
            this.file1Status = 2; // Archivo con error
          } else {
            this.file2Status = 2; // Archivo con error
          }
          return;
        }
        // Para depurar y verificar el valor
      },
      error: (error) => {
        console.error('Error al leer el archivo.', error);
      },
    });
  }

  calcular() {
    console.log('Matriz discretizada:', this.obtenerMatrizDiscretizada(1));
    this.realizarEntrenamientoSimple();
  }

  validateFile(file: any, originalFile: File, fileId: 1 | 2): boolean {
    console.log('Validando archivo...');
    if (
      this.validateVacios(file, fileId) &&
      this.validateFormat(file, originalFile, fileId) &&
      this.validateTargetClass(file, fileId)
    ) {
      return true;
    }
    console.log('Archivo invalido');
    return false;
  }
  validateTargetClass(file: any, fileId: 1 | 2): boolean {
    // Validar que exista un clase categorica en la primera o ultima columna de una fila
    // Como siempre hay cabecera, los datos se encuentran a partir de la fila 1

    if (file[1][0] && file[1][0].trim() !== '' && isNaN(Number(file[1][0]))) {
      // console.log('Clase encontrada:', file[1][0]);
      console.log('Si existe una clase objetivo');
      this.claseObjetivo = 0; // Si la clase objetivo se encuentra en la primera columna, asignamos el valor 0 a la variable global
      return true;
    }
    if (
      file[1][file[0].length - 1] &&
      file[1][file[0].length - 1].trim() !== '' &&
      isNaN(Number(file[1][file[0].length - 1]))
    ) {
      // console.log('Clase encontrada:', file[1][file[0].length - 1]);
      console.log('Si existe una clase objetivo');
      this.claseObjetivo = 1; // Si la clase objetivo se encuentra en la ultima columna, asignamos el valor 1 a la variable global
      return true;
    }
    // Mensaje de error
    console.log(
      'No se encontro una clase objetivo\nValor de la primera columna:',
      file[1][0],
      '\nValor de la ultima columna:',
      file[1][file[0].length - 1],
    );
    this.setErrorMessage('No se encontro una clase objetivo', fileId);

    return false;
  }
  validateFormat(file: any, originalFile: File, fileId: 1 | 2): boolean {
    const nombre = originalFile.name || '';
    console.log('nombre', nombre);
    if (nombre.endsWith('.csv') || nombre.endsWith('.data')) {
      console.log('Archivo con formato valido');
      this.setErrorMessage('Formato invalido', fileId);
      return true;
    }
    console.log('Archivo con formato invalido');
    return false;
  }
  validateVacios(file: any, fileId: 1 | 2): boolean {
    for (let i = 0; i < file.length; i++) {
      for (let j = 0; j < file[i].length; j++) {
        if (
          file[i][j] === null ||
          file[i][j] === undefined ||
          file[i][j].toString().trim() === ''
        ) {
          console.log('Se encontro un dato vacio');
          this.setErrorMessage('Tiene datos faltantes', fileId);
          return false;
        }
      }
    }
    return true;
  }
  setErrorMessage(msg: string, fileId: 1 | 2) {
    if (fileId === 1) this.errorMessage1 = msg;
    else this.errorMessage2 = msg;
  }
  onDatasetSelected() {
    this.archivoExterno = !this.archivoExterno;
    console.log('Checkbox cambiado, valor actual:', this.archivoExterno);
  }

  // =============================================================================
  // =============================  DISCRETIZACIÓN ===============================
  // =============================================================================
  obtenerCategorias(fileid: 1 | 2) {
    // Asumo que la clase a predecir se encuentra en la última columna del dataset
    let rawData: string[][];
    fileid === 1 ? (rawData = this.rawData1) : (rawData = this.rawData2);
    return new Set(
      rawData
        .map((d) => (this.claseObjetivo === 1 ? d[d.length - 1] : d[0]))
        .filter((_, index) => index !== 0),
    );
  }

  obtenerValorDiscretizado(
    rangoIntervalo: number,
    min: number,
    variableContinua: number,
    fileid: 1 | 2,
  ) {
    const intervaloDiscretizacion = this.formulario.get('intervaloDiscretizacion')?.value;

    if (!intervaloDiscretizacion) {
      console.error('El intervalo de discretización no se encuentra definido');
      return;
    }

    let limiteInferior = min;

    for (let i = 0; i < parseInt(intervaloDiscretizacion); i++) {
      let limiteSuperior = limiteInferior + rangoIntervalo;

      if (variableContinua >= limiteInferior && variableContinua < limiteSuperior) {
        return 'Categoría ' + (i + 1);
      }

      limiteInferior = limiteSuperior;
    }

    // Si es mayor al último rango
    return 'Categoría ' + intervaloDiscretizacion;
  }

  obtenerTraspuesta(matriz: any[][]) {
    let traspuesta = new Array(matriz[0].length).fill('').map(() => Array(matriz.length).fill(''));
    for (let filas = 0; filas < matriz.length; filas++) {
      for (let columnas = 0; columnas < matriz[filas].length; columnas++) {
        traspuesta[columnas][filas] = matriz[filas][columnas];
      }
    }
    return traspuesta;
  }

  obtenerMatrizDiscretizada(fileid: 1 | 2) {
    // La verdad no estoy muy seguro de si se tenga que hacer así, pero bueno, será una buena base, aún tengo mis dudas
    const intervaloDiscretizacion = this.formulario.value.intervaloDiscretizacion;
    console.log('Entro a generar la matriz discretizada con fileid:', fileid);

    if (!intervaloDiscretizacion) {
      console.error('El intervalo de discretización no se encuentra definido');
      return;
    }

    let matrizDiscretizada: any[] = [];
    let min = 0;
    let max = 0;
    let rangoIntervalo = 0;
    let columna: any[] = [];
    let rawData: string[][];
    fileid === 1 ? (rawData = this.rawData1) : (rawData = this.rawData2);

    for (let columnas = 0; columnas < rawData[columnas].length; columnas++) {
      // Filas de la matriz
      // Hago esto para obtener como arreglo separados las columnas de la matriz, facilita los cálculos
      // También clasifica el tipo si es continua las transforma a número sino me retorna el string
      // El filter nada más lo utilizo para que no me retorne las cabeceras que vienen en la matriz original que están al inicio (0)
      columna = rawData
        .map((d) => (!isNaN(Number(d[columnas])) ? Number(d[columnas]) : d[columnas]))
        .filter((_, index) => index !== 0);

      if (columna.every((elemento) => !isNaN(Number(elemento)))) {
        min = Math.min(...(columna as number[]));
        max = Math.max(...(columna as number[]));
        rangoIntervalo = (max - min) / parseInt(intervaloDiscretizacion);

        let columnaDiscretizada = columna.map((elemento, index) => {
          return (columna[index] = this.obtenerValorDiscretizado(
            rangoIntervalo,
            min,
            elemento,
            fileid,
          ));
        });
        matrizDiscretizada.push(columnaDiscretizada);
      } else {
        matrizDiscretizada.push(columna);
      }
    }

    return this.obtenerTraspuesta(matrizDiscretizada);
  }

  // =============================================================================
  // ===========================  EVALUACIÓN SIMPLE ==============================
  // =============================================================================
  realizarEntrenamientoSimple() {
    // En todos los ciclos anidados iteré por columnas porque me parece más intuitivo y me confunde menos
    const matrizDiscretizada = this.obtenerMatrizDiscretizada(1);
    const porcentajeEntrenamiento = this.formulario.value.porcentajeEntrenamiento;

    if (!matrizDiscretizada) {
      console.error('La matriz discretizada no se encuentra definida');
      return;
    }

    if (!porcentajeEntrenamiento) {
      console.error('El porcentaje de entrenamiento no se encuentra definido');
      return;
    }

    // Mezclo las filas de la matriz, lo hago porque en veces el dataset viene ordenado y salen frecuencias cero
    matrizDiscretizada.sort(() => Math.random() - 0.5);

    const clases = Array.from(this.obtenerCategorias(1));
    const limiteSuperiorEntrenamiento = Math.floor(
      matrizDiscretizada.length * (parseFloat(porcentajeEntrenamiento) / 100),
    );

    let objetoConteo: any = {};
    for (let i = 0; i < clases.length; i++) {
      objetoConteo = {
        ...objetoConteo,
        [clases[i]]: { frecuencia: 0 },
      };
    }

    let datos = matrizDiscretizada.map((arr) =>
      this.claseObjetivo === 1 ? arr[arr.length - 1] : arr[0],
    );

    for (let i = 0; i < limiteSuperiorEntrenamiento; i++) {
      const variableClaseObjetivo = datos[i];
      objetoConteo[variableClaseObjetivo]['frecuencia']++;
    }

    // Realizar el conteo!!!
    for (let columnas = 0; columnas < matrizDiscretizada[0].length - 1; columnas++) {
      for (let filas = 0; filas < limiteSuperiorEntrenamiento; filas++) {
        const nombreCampoColumna = 'Columna ' + (columnas + 1);
        const nombreCampoCategoria = matrizDiscretizada[filas][columnas];
        const nombreClase =
          this.claseObjetivo === 1
            ? matrizDiscretizada[filas][matrizDiscretizada[filas].length - 1]
            : matrizDiscretizada[filas][0];

        if (!objetoConteo[nombreClase][nombreCampoColumna])
          objetoConteo[nombreClase][nombreCampoColumna] = {};
        if (!objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria])
          objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria] = 0;

        objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria]++;
      }
    }

    let valoresUnicosPorColumna: any = {};
    for (let columnas = 0; columnas < matrizDiscretizada[0].length - 1; columnas++) {
      const nombreCampoColumna = 'Columna ' + (columnas + 1);
      const valoresUnicos = new Set(matrizDiscretizada.map((arr) => arr[columnas]));
      valoresUnicosPorColumna[nombreCampoColumna] = valoresUnicos.size;
    }

    let objetoProbabilidades: any = {};
    for (let i = 0; i < clases.length; i++) {
      objetoProbabilidades[clases[i]] = {
        probabilidadFrecuencia: objetoConteo[clases[i]].frecuencia / limiteSuperiorEntrenamiento,
      };
    }

    // Aplicar el suavizado y cálculo de probabilidades
    for (const [nombreClase, dataClase] of Object.entries(objetoConteo)) {
      const claseInfo = dataClase as any;

      for (const columna in valoresUnicosPorColumna) {
        const k = valoresUnicosPorColumna[columna];

        // Si la columna no existe en esa clase, inicializarla
        if (!claseInfo[columna]) {
          claseInfo[columna] = {};
        }

        // Obtener todos los valores posibles de esa columna
        const valoresUnicos = new Set(
          matrizDiscretizada
            .slice(0, limiteSuperiorEntrenamiento)
            .map((arr) => arr[parseInt(columna.split(' ')[1]) - 1]),
        );

        // Crear estructura en probabilidades
        if (!objetoProbabilidades[nombreClase][columna]) {
          objetoProbabilidades[nombreClase][columna] = {};
        }

        valoresUnicos.forEach((valorCategoria: any) => {
          const conteo = claseInfo[columna][valorCategoria] ?? 0;
          const probabilidad = (conteo + 1) / (claseInfo.frecuencia + k);
          objetoProbabilidades[nombreClase][columna][valorCategoria] = probabilidad;
        });
      }
    }

    let resultado: any = {};
    for (let i = 0; i < clases.length; i++) {
      resultado = {
        ...resultado,
        [clases[i]]: { probabilidad: 0 },
      };
    }

    function predecir(fila: any[]) {
      let resultados: any = {};

      for (const clase in objetoProbabilidades) {
        let prob = objetoProbabilidades[clase].probabilidadFrecuencia;

        fila.slice(0, -1).forEach((valor, index) => {
          const columna = 'Columna ' + (index + 1);
          const probCondicional = objetoProbabilidades[clase][columna]?.[valor] ?? 1e-6;
          prob *= probCondicional;
        });

        resultados[clase] = prob;
      }

      // Elegir la mejor clase
      const clasePredicha = Object.entries(resultados).sort(
        (a, b) => (b[1] as number) - (a[1] as number),
      )[0][0];

      return { clasePredicha, resultados };
    }

    // Predicción de los datos
    let correctos = 0;
    let total = 0;
    for (let i = limiteSuperiorEntrenamiento; i < matrizDiscretizada.length; i++) {
      const fila = matrizDiscretizada[i];
      const claseReal = this.claseObjetivo === 1 ? fila[fila.length - 1] : fila[0];
      const { clasePredicha, resultados } = predecir(fila);
      if (clasePredicha === claseReal) correctos++;
      total++;
    }

    console.log('Precisión: ', correctos / total);
  }
}
