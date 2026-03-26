import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import Papa from 'papaparse';
import { dividirEstratificado } from './estratificacion-aleatoria';

interface matrizConfusion {
  ID: number;
  ValorReal: string;
  ValorPredicho: string;
  precision: boolean;
  recall: boolean;
  resultado: 'TP' | 'TN' | 'FP' | 'FN';
}
interface metricas {}

interface resultadoColumStats {
  columna: number;
  categorias: {
    nombre: string;
    media: number;
    desviacionEstandar: number;
  }[];
}
interface resultadoDistNorm {
  columna: number;
  categoria: string;
  resultado: number[];
}
interface resultadoFuncionDensidad {
  instancia: number;
  scores: {
    [categoria: string]: number; // Ejemplo salida { "iris-setosa": 1.456, "iris-versicolor": 1.092, "iris-virgnica": 1.20}
  };
}
interface resultadoPrediccion {
  instancia: number;
  claseReal: string;
  clasePredicha: string;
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
  tipoEvaluacion: string = '';
  // Dataset original sin procesar, se asigna al cargar el archivo
  rawData1: string[][] = [];
  rawData2: string[][] = [];
  resultadosPrediccion: resultadoPrediccion[] = [];
  // Manejar el estado de carga de los archivos
  file1Status: number = 0; // 0 para no cargado, 1 para cargado correctamente, 2 para error
  file2Status: number = 0; // 0 para no cargado, 1 para cargado correctamente, 2 para error

  // Variables para almacenar mensajes de error específicos para cada archivo
  errorMessage1: string = '';
  errorMessage2: string = '';
  // Nueva variable para el error general
  errorFormulario: string = '';

  datasetSeleccionado: boolean = false;

  private fb = inject(FormBuilder);

  formulario = this.fb.group({
    //es para limitar los valores de los inputs
    porcentajeEntrenamiento: ['', [Validators.required, Validators.min(50), Validators.max(90)]],
    intervaloDiscretizacion: ['', [Validators.required, Validators.min(2), Validators.max(8)]],
    kVeces: ['', [Validators.required, Validators.min(2), Validators.max(10)]],
  });

  // =============================================================================
  //  =====================  VALIDACIÓN Y CARGA DE DATASETS ======================
  // =============================================================================
  // Función que se ejecuta al seleccionar un archivo para obtener el objeto File y almacenarlo en la variable global
  onFileSelected(event: Event, fileId: 1 | 2) {
    const target = event.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      const file = target.files[0];
      this.resultadosPrediccion = []; // limpiar resultados anteriores
      // ***DEBUG console.log(`Archivo ${fileId} cargado en memoria:`, file.name);
      // Pasamos el archivo directamente en lugar de usar una variable global
      this.loadFile(file, fileId);
    }
  }

  setTipoEvaluacion(tipo: string) {
    this.tipoEvaluacion = tipo;
    // console.log('Tipo de evaluación', this.tipoEvaluacion);

    if (tipo === 'simple' && this.archivoExterno === false) {
      this.formulario.get('kVeces')?.setValue('');
      this.formulario.get('kVeces')?.disable();
      this.formulario.get('porcentajeEntrenamiento')?.enable();
    } else if (tipo === 'cruzada') {
      this.formulario.get('porcentajeEntrenamiento')?.setValue('');
      this.formulario.get('porcentajeEntrenamiento')?.disable();
      this.formulario.get('kVeces')?.enable();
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
          // ***DEBUG console.log('Archivo', file.name, 'valido');
          // Validar primer archivo
          if (fileId === 1) {
            this.rawData1 = data;
            this.file1Status = 1; // Archivo cargado correctamente
            this.errorMessage1 = ''; // Limpiar mensaje de error
            // console.log('Archivo parseado', this.rawData1);
            // console.log('Matriz discretizada:', this.obtenerMatrizDiscretizada(1)); // <--- Discretización de la matriz
            // console.log('DEBUG:', this.obtenerFuncionDensidad(1));
          } else if (fileId === 2) {
            this.rawData2 = data;
            this.file2Status = 1; // Archivo cargado correctamente
            this.errorMessage2 = ''; // Limpiar mensaje de error
            // ***DEBUG console.log('Archivo parseado 2', this.rawData2);
            // ***DEBUG console.log('Matriz discretizada 2:', this.obtenerMatrizDiscretizada(2));
          }
        } else {
          if (fileId === 1) {
            this.file1Status = 2; // Archivo con error
            this.resultadosPrediccion = []; // limpiar resultados anteriores
          } else {
            this.file2Status = 2; // Archivo con error
            this.resultadosPrediccion = []; // limpiar resultados anteriores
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
    this.errorFormulario = '';

    //VALIDACIONES GENERALES DEL FORM

    // Validar que se haya cargado el archivo 1
    if (this.file1Status !== 1) {
      this.errorFormulario = 'Debes cargar un dataset antes de continuar.';
      return;
    }

    // Validar que se haya seleccionado tipo de dataset
    if (!this.datasetSeleccionado) {
      this.errorFormulario = 'Selecciona una opción de dataset: mismo dataset o archivo externo.';
      return;
    }

    // Validar que se haya seleccionado tipo de evaluación
    if (!this.tipoEvaluacion) {
      this.errorFormulario = 'Selecciona un tipo de evaluación.';
      return;
    }

    // Validar que validación cruzada no se use con archivo externo
    if (this.tipoEvaluacion === 'cruzada' && this.archivoExterno) {
      this.errorFormulario =
        'La validación cruzada no es compatible con un archivo externo. Usa evaluación simple.';
      return;
    }

    // Validar campos según tipo de evaluación
    // Agregue que cuando exista un archivo externo obvie esta validación, pues no necesitamos un % con archivos externos <------- JORGE
    if (this.tipoEvaluacion === 'simple' && this.archivoExterno === false) {
      const pct = parseFloat(this.formulario.get('porcentajeEntrenamiento')?.value || '');
      if (isNaN(pct) || pct < 50 || pct > 90) {
        this.errorFormulario = 'El porcentaje de entrenamiento debe estar entre 50 y 90.';
        return;
      }
    }

    if (this.tipoEvaluacion === 'cruzada') {
      const k = parseInt(this.formulario.get('kVeces')?.value || '');
      if (isNaN(k) || k < 2 || k > 10) {
        this.errorFormulario = 'K veces debe estar entre 2 y 10.';
        return;
      }
    }

    // Validar intervalo de discretización
    const intervaloRaw = this.formulario.get('intervaloDiscretizacion')?.value ?? '';
    const intervalo = intervaloRaw === '' || intervaloRaw === null ? 0 : parseInt(intervaloRaw);
    if (intervalo !== 0 && (isNaN(intervalo) || intervalo < 2 || intervalo > 8)) {
      this.errorFormulario =
        'El intervalo de discretización debe ser 0 (sin discretizar) o entre 2 y 8.';
      return;
    }

    // Validar archivo externo si fue seleccionado
    if (this.archivoExterno && this.file2Status !== 1) {
      this.errorFormulario = 'Debes cargar el archivo de pruebas externo.';
      return;
    }

    // Validar compatibilidad de columnas entre archivo 1 y archivo externo
    if (this.archivoExterno && this.file2Status === 1) {
      const cols1 = this.rawData1[0]?.length ?? 0;
      const cols2 = this.rawData2[0]?.length ?? 0;
      if (cols1 !== cols2) {
        this.errorFormulario = `Los archivos no son compatibles: el dataset tiene ${cols1} columnas y el archivo externo tiene ${cols2}.`;
        return;
      }
    }

    // Advertir si dataset es categórico puro y el intervalo es 0
    if (intervalo === 0) {
      const rawData = this.rawData1.slice(1);
      const tieneSoloCategoricas = rawData[0].every((val) => isNaN(Number(val)));
      if (tieneSoloCategoricas) {
        this.errorFormulario =
          'El dataset parece ser categórico. Usa un intervalo mayor a 0 para discretizar.';
        return;
      }
    }

    // Validar si se va a realizar el calculo con variables categorias o mixtas/continuas
    const intervaloDiscretizacion = this.formulario.value.intervaloDiscretizacion;
    const modoCategorico = !!intervaloDiscretizacion && intervaloDiscretizacion !== '0';

    const fileid: 1 | 2 = this.archivoExterno ? 2 : 1;
    if (this.tipoEvaluacion === 'simple') {
      console.log('Entro a simple');
      if (this.archivoExterno) {
        this.entrenamientoSimpleExterno(modoCategorico);
        console.log(this.resultadosPrediccion);
      } else {
        this.realizarEntrenamientoSimple(fileid, modoCategorico);
      }
    } else if (this.tipoEvaluacion === 'cruzada') {
      console.log('Entro a kfold');
      this.realizarEntrenamientoKFold(fileid, modoCategorico);
    }

    // console.log('Resultados', this.resultadosPrediccion);
  }

  validateFile(file: any, originalFile: File, fileId: 1 | 2): boolean {
    // ***DEBUG console.log('Validando archivo...');
    if (
      this.validateVacios(file, fileId) &&
      this.validateFormat(file, originalFile, fileId) &&
      this.validateTargetClass(file, fileId)
    ) {
      // Si es el archivo externo y ya existe el dataset principal, validar compatibilidad
      if (fileId === 2 && this.rawData1.length > 0) {
        return this.validateCompatibilidad(file);
      }
      return true;
    }
    // ***DEBUG console.log('Archivo invalido');
    return false;
  }
  validateTargetClass(file: any, fileId: 1 | 2): boolean {
    // Validar que exista un clase categorica en la primera o ultima columna de una fila
    // Si la ultima columna es categorica regresa 1 de una
    if (
      file[1][file[0].length - 1] &&
      file[1][file[0].length - 1].trim() !== '' &&
      isNaN(Number(file[1][file[0].length - 1]))
    ) {
      // console.log('Clase encontrada:', file[1][file[0].length - 1]);
      // ***DEBUG console.log('Si existe una clase objetivo');
      console.log('Clase objetivo', file[1]);
      this.claseObjetivo = 1; // Si la clase objetivo se encuentra en la ultima columna, asignamos el valor 1 a la variable global
      return true;
    } else if (file[1][0] && file[1][0].trim() !== '' && isNaN(Number(file[1][0]))) {
      // console.log('Clase encontrada:', file[1][0]);
      // ***DEBUG console.log('Si existe una clase objetivo');
      this.claseObjetivo = 0; // Si la clase objetivo se encuentra en la primera columna, asignamos el valor 0 a la variable global
      return true;
    }
    // Mensaje de error
    // console.log(
    //   'No se encontro una clase objetivo\nValor de la primera columna:',
    //   file[1][0],
    //   '\nValor de la ultima columna:',
    //   file[1][file[0].length - 1],
    // );
    this.setErrorMessage('No se encontro una clase objetivo', fileId);

    return false;
  }
  validateFormat(file: any, originalFile: File, fileId: 1 | 2): boolean {
    const nombre = originalFile.name || '';

    if (nombre.endsWith('.csv') || nombre.endsWith('.data')) {
      // Validar delimitador solo si el formato es correcto
      if (file.length > 1) {
        const filaTexto = file[1][0];
        if (typeof filaTexto === 'string' && filaTexto.includes(';')) {
          this.setErrorMessage('Archivo mal formateado: delimitador incorrecto (";")', fileId);
          return false;
        }
      }
      return true;
    }

    this.setErrorMessage('El archivo debe ser .csv o .data', fileId);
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
          // ***DEBUG console.log('Se encontro un dato vacio');
          this.setErrorMessage('Tiene datos faltantes', fileId);
          return false;
        }
      }
    }
    return true;
  }
  validateCompatibilidad(file2: string[][]): boolean {
    const data1 = this.rawData1;

    if (file2[1].length === 1) {
      this.setErrorMessage(
        'Archivo mal formateado: delimitador incorrecto (posiblemente ";" en lugar de ",")',
        2,
      );
      //Limpia de datos
      this.rawData2 = [];
      this.file2Status = 2;
      this.resultadosPrediccion = [];
      return false;
    }

    // Validar que ambos archivos tengan el mismo número de columnas
    if (data1[0].length !== file2[0].length) {
      this.setErrorMessage(
        `Columnas incompatibles: el dataset tiene ${data1[0].length} columnas y el archivo externo tiene ${file2[0].length}.`,
        2,
      );
      //Limpia de datos
      this.rawData2 = [];
      this.file2Status = 2;
      this.resultadosPrediccion = [];
      return false;
    }

    // Validar que cada columna tenga el mismo tipo de dato (numérico o categórico)
    const filaRef1 = data1[1]; // Primera fila de datos del dataset principal
    const filaRef2 = file2[1]; // Primera fila de datos del archivo externo

    for (let i = 0; i < filaRef1.length; i++) {
      const esNumerico1 = !isNaN(Number(filaRef1[i]));
      const esNumerico2 = !isNaN(Number(filaRef2[i]));

      if (esNumerico1 !== esNumerico2) {
        this.setErrorMessage(
          `Tipos incompatibles en la columna ${i + 1}: uno es numérico y el otro es categórico.`,
          2,
        );
        //Limpia de datos
        this.rawData2 = [];
        this.file2Status = 2;
        this.resultadosPrediccion = [];
        return false;
      }
    }

    // Validar que la clase objetivo tenga las mismas categorías en ambos archivos
    const posClase = this.claseObjetivo === 1 ? data1[0].length - 1 : 0;

    const categoriasData1 = new Set(data1.slice(1).map((fila) => fila[posClase]));
    const categoriasData2 = new Set(file2.slice(1).map((fila) => fila[posClase]));

    // Verificar que todas las categorías del archivo externo existan en el dataset principal
    for (const cat of categoriasData2) {
      if (!categoriasData1.has(cat)) {
        this.setErrorMessage(
          `La clase "${cat}" del archivo externo no existe en el dataset principal.`,
          2,
        );
        //Limpia de datos
        this.rawData2 = [];
        this.file2Status = 2;
        this.resultadosPrediccion = [];
        return false;
      }
    }

    return true;
  }
  setErrorMessage(msg: string, fileId: 1 | 2) {
    if (fileId === 1) this.errorMessage1 = msg;
    else this.errorMessage2 = msg;
  }
  onDatasetSelected(bol: boolean) {
    this.archivoExterno = bol;
    // Agregue que se limpie el valor del porcentaje al seleccionar un archivo externo <------- JORGE
    if (this.archivoExterno === true) {
      this.formulario.get('porcentajeEntrenamiento')?.setValue('');
    }
    this.datasetSeleccionado = true;
    this.file2Status = 0;
    this.errorFormulario = '';
    // ***DEBUG console.log('Checkbox cambiado, valor actual:', this.archivoExterno);
  }

  // =============================================================================
  // =============================  DISCRETIZACIÓN  ==============================
  // =============================================================================
  obtenerCategorias(fileid: 1 | 2, filas?: string[][]) {
    // Asumo que la clase a predecir se encuentra en la última columna del dataset
    let rawData: string[][];
    if (filas) {
      rawData = filas;
    } else {
      fileid === 1
        ? (rawData = this.rawData1.filter((_, index) => index !== 0))
        : (rawData = this.rawData2.filter((_, index) => index !== 0));
    }

    return new Set(rawData.map((d) => (this.claseObjetivo === 1 ? d[d.length - 1] : d[0])));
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
    // console.log('Entro a generar la matriz discretizada con fileid:', fileid);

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
  // =====================  DIST NORM + FUNCIÓN DENSIDAD  ========================
  // =============================================================================
  obtenerColumStats(
    fileid: 1 | 2,
    claseObjetivoPos: number,
    filas: string[][],
  ): resultadoColumStats[] {
    // Seleccionamos el dataset a utilizar
    let rawData: string[][];
    if (filas) {
      rawData = filas;
    } else {
      fileid === 1
        ? (rawData = this.rawData1.filter((_, index) => index !== 0))
        : (rawData = this.rawData2.filter((_, index) => index !== 0));
    }
    //Matriz reusltado con los calculos de cada columna
    let resultadoColumStats: resultadoColumStats[] = [];

    // Obtener las categorias unicas de la clase objetivo
    const categorias = Array.from(this.obtenerCategorias(fileid, rawData));
    const totalCategorias = categorias.length; // Usar para las variables no continuas

    // Verificar que la columna sea continua, si es así calcular media y desviacion estandar, sino contar la frecuencia de cada categoria
    for (let i = 0; i < rawData[0].length; i++) {
      if (i === claseObjetivoPos) continue;

      let columna: any[] = rawData.map((d) =>
        !isNaN(Number(d[i])) && d[i].trim() !== '' ? Number(d[i]) : d[i],
      );

      const categoriaStats: resultadoColumStats['categorias'] = [];

      //Ahora que la columna ya esta mapeada, vamos a calcular la media y desviacion por cada categoria de la clase objetivo
      if (columna.every((elemento) => typeof elemento === 'number' && !isNaN(elemento))) {
        // Iterar por cada categoria para realizar los calculos de cada una
        for (let j = 0; j < totalCategorias; j++) {
          let columnaCategoria = columna.filter((_, index) => {
            return rawData[index][claseObjetivoPos] === categorias[j];
          }) as number[];

          // Media
          const mediaCategoria =
            columnaCategoria.reduce((a, b) => a + b, 0) / columnaCategoria.length;

          // Desv std
          const desviacionEstandarCategoria = Math.sqrt(
            columnaCategoria.reduce((a, b) => a + Math.pow(b - mediaCategoria, 2), 0) /
              columnaCategoria.length,
          );

          // Almacenar los resultados en la matriz resultadoDistNormal
          categoriaStats.push({
            nombre: categorias[j],
            media: mediaCategoria,
            desviacionEstandar: desviacionEstandarCategoria,
          });
        }
      } else {
        // Regresar 0 para que la función distNorm lo detecte y use suavizado de laplace
        for (let j = 0; j < totalCategorias; j++) {
          categoriaStats.push({
            nombre: categorias[j],
            media: 0,
            desviacionEstandar: 0,
          });
        }
      }
      resultadoColumStats.push({ columna: i, categorias: categoriaStats });
    }
    return resultadoColumStats; // Retornar stats de las categorias
  }

  obtenerDistNorm(
    fileid: 1 | 2,
    claseObjetivoPos: number,
    modoCategorico: boolean,
    filas?: string[][],
  ): resultadoDistNorm[] {
    // Seleccionar dataset y eliminar la cabecera
    let rawData: string[][];
    if (filas) {
      rawData = filas;
    } else {
      fileid === 1
        ? (rawData = this.rawData1.filter((_, index) => index !== 0))
        : (rawData = this.rawData2.filter((_, index) => index !== 0));
    }
    let resultadoDist: resultadoDistNorm[] = [];
    const columStats = this.obtenerColumStats(fileid, claseObjetivoPos, rawData);
    for (const statCol of columStats) {
      const i = statCol.columna; // Guardada para devolver el valor en resultadoDistNorm

      // Si la variables es categorica realizar suavizado de laplace
      if (modoCategorico) {
        const valoresUnicos = Array.from(new Set(rawData.map((fila) => fila[i])));
        const k = valoresUnicos.length;
        for (const cat of statCol.categorias) {
          // Contar cuántas veces aparece cada valor dentro de esta categoría
          let conteoValores: any = {};
          for (let v = 0; v < valoresUnicos.length; v++) {
            conteoValores[valoresUnicos[v]] = 0;
          }

          let frecuenciaClase = 0;
          for (let f = 0; f < rawData.length; f++) {
            if (rawData[f][claseObjetivoPos] === cat.nombre) {
              conteoValores[rawData[f][i]]++;
              frecuenciaClase++;
            }
          }

          // Por cada registro, buscar qué valor tiene y asignarle su probabilidad
          const distLaplaceResultados = rawData.map((fila) => {
            const valorRegistro = fila[i];
            const conteo = conteoValores[valorRegistro] ?? 0;
            return (conteo + 1) / (frecuenciaClase + k); // Suavizante
          });

          resultadoDist.push({
            columna: i,
            categoria: cat.nombre,
            resultado: distLaplaceResultados,
          });
        }
      } else {
        for (const cat of statCol.categorias) {
          // Calcular la dist norm para cada valor de la categoría
          const distNormResultados = rawData.map((fila) => {
            const x = Number(fila[i]);
            if (isNaN(x)) return 0;
            return this.calcularDistNorm(x, cat.media, cat.desviacionEstandar);
          });

          resultadoDist.push({
            columna: i,
            categoria: cat.nombre,
            resultado: distNormResultados,
          });
        }
      }
    }

    return resultadoDist;
  }
  // f(x) = (1 / (σ√2π)) * e^(-(x-μ)²/2σ²)
  calcularDistNorm(x: number, media: number, desviacion: number): number {
    if (desviacion === 0) return x === media ? 1 : 0; // evitar división por cero
    const exponente = -Math.pow(x - media, 2) / (2 * Math.pow(desviacion, 2));

    return (1 / (desviacion * Math.sqrt(2 * Math.PI))) * Math.exp(exponente);
  }

  obtenerFuncionDensidad(
    fileid: 1 | 2,
    modoCategorico: boolean,
    claseObjetivoPos: number,
    filas?: string[][],
  ): resultadoFuncionDensidad[] {
    let rawData: string[][];
    // Aceptar que solo una parte del dataset sea calculado, para la evaluación cruzada
    if (filas) {
      rawData = filas;
    } else {
      fileid === 1
        ? (rawData = this.rawData1.filter((_, index) => index !== 0))
        : (rawData = this.rawData2.filter((_, index) => index !== 0));
    }

    // Obtener el resultado de la Dist Norm y las categorias de la claseObjetivo
    const resultadoDistNorm = this.obtenerDistNorm(
      fileid,
      claseObjetivoPos,
      modoCategorico,
      rawData,
    );
    const categorias = Array.from(this.obtenerCategorias(fileid, rawData));

    // ***DEBUG console.log("Categorias:", categorias);
    // Contar cuantes veces aparece categoria en la clase objetivo
    let conteoCategorias: any = {};
    for (let i = 0; i < categorias.length; i++) {
      conteoCategorias[categorias[i]] = 0;
    }
    for (let i = 0; i < rawData.length; i++) {
      const clase = rawData[i][claseObjetivoPos];
      conteoCategorias[clase]++;
    }

    //***DEBUG console.log("Conteo:", conteoCategorias);
    let resultado: resultadoFuncionDensidad[] = [];
    for (let i = 0; i < rawData.length; i++) {
      let scores: any = {};

      for (let j = 0; j < categorias.length; j++) {
        const cat = categorias[j];
        const probabilidadPriori = conteoCategorias[cat] / rawData.length;

        // Filtramos en resultadoDistNorm las celdas que correspondan a esta categoría
        let score = probabilidadPriori;
        for (let k = 0; k < resultadoDistNorm.length; k++) {
          if (resultadoDistNorm[k].categoria === cat) {
            score *= resultadoDistNorm[k].resultado[i];
          }
        }

        scores[cat] = score;
      }

      resultado.push({ instancia: i, scores });
    }
    return resultado;
  }
  // =============================================================================
  // ===========================  EVALUACIÓN SIMPLE ==============================
  // =============================================================================
  realizarEntrenamientoSimple(fileid: 1 | 2, modoCategorico: boolean) {
    // Limpiar la variable global
    this.resultadosPrediccion = [];

    let rawData: string[][];
    fileid === 1
      ? (rawData = this.rawData1.filter((_, index) => index !== 0))
      : (rawData = this.rawData2.filter((_, index) => index !== 0));

    // En todos los ciclos anidados iteré por columnas porque me parece más intuitivo y me confunde menos
    const porcentajeEntrenamiento = this.formulario.value.porcentajeEntrenamiento;
    const intervaloDiscretizacion = Number(this.formulario.value.intervaloDiscretizacion);
    let matrizDiscretizada: string[][] = [];
    if (!porcentajeEntrenamiento) {
      console.error('El porcentaje de entrenamiento no se encuentra definido');
      return;
    }
    // Flujo categorico
    if (modoCategorico) {
      if (intervaloDiscretizacion !== 0) {
        matrizDiscretizada = this.obtenerMatrizDiscretizada(fileid)!;
        console.log(matrizDiscretizada);
      } else {
        matrizDiscretizada = rawData;
        console.log(matrizDiscretizada);
      }

      if (!matrizDiscretizada) {
        console.error('La matriz discretizada no se encuentra definida');
        return;
      }

      // Aplicamos la división estratificada en lugar del sort aleatorio simple
      // Esto garantiza que cada clase quede representada en la misma proporción en train y test
      const { train: datosTrain, test: datosTest } = dividirEstratificado(
        matrizDiscretizada,
        parseFloat(porcentajeEntrenamiento),
        this.claseObjetivo,
      );

      // Ver cuantas filas quedaron en cada conjunto
      console.log('Total dataset:', matrizDiscretizada.length);
      console.log('Total train:', datosTrain.length);
      console.log('Total test:', datosTest.length);

      // Ver cuantas instancias de cada clase quedaron en train
      const conteoClasesTrain: any = {};
      for (const fila of datosTrain) {
        const clase = this.claseObjetivo === 1 ? fila[fila.length - 1] : fila[0];
        conteoClasesTrain[clase] = (conteoClasesTrain[clase] ?? 0) + 1;
      }
      console.log('Clases en train:', conteoClasesTrain);

      // Ver cuantas instancias de cada clase quedaron en test
      const conteoClasesTest: any = {};
      for (const fila of datosTest) {
        const clase = this.claseObjetivo === 1 ? fila[fila.length - 1] : fila[0];
        conteoClasesTest[clase] = (conteoClasesTest[clase] ?? 0) + 1;
      }
      console.log('Clases en test:', conteoClasesTest);

      const clases = Array.from(this.obtenerCategorias(1));

      let objetoConteo: any = {};
      for (let i = 0; i < clases.length; i++) {
        objetoConteo = {
          ...objetoConteo,
          [clases[i]]: { frecuencia: 0 },
        };
      }

      // ya no se necesita esto
      // let datos = matrizDiscretizada.map((arr) =>
      //   this.claseObjetivo === 1 ? arr[arr.length - 1] : arr[0],
      // );

      // Cuenta la frecuencia de cada clase en el conjunto de entrenamiento
      for (let i = 0; i < datosTrain.length; i++) {
        const variableClaseObjetivo =
          this.claseObjetivo === 1 ? datosTrain[i][datosTrain[i].length - 1] : datosTrain[i][0];
        objetoConteo[variableClaseObjetivo]['frecuencia']++;
      }

      // Realizar el conteo!!!
      for (let columnas = 0; columnas < datosTrain[0].length - 1; columnas++) {
        for (let filas = 0; filas < datosTrain.length; filas++) {
          const nombreCampoColumna = 'Columna ' + (columnas + 1);
          const nombreCampoCategoria = datosTrain[filas][columnas];
          const nombreClase =
            this.claseObjetivo === 1
              ? datosTrain[filas][datosTrain[filas].length - 1]
              : datosTrain[filas][0];

          if (!objetoConteo[nombreClase][nombreCampoColumna])
            objetoConteo[nombreClase][nombreCampoColumna] = {};
          if (!objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria])
            objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria] = 0;

          objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria]++;
        }
      }

      let valoresUnicosPorColumna: any = {};
      for (let columnas = 0; columnas < datosTrain[0].length - 1; columnas++) {
        const nombreCampoColumna = 'Columna ' + (columnas + 1);
        const valoresUnicos = new Set(datosTrain.map((arr) => arr[columnas]));
        valoresUnicosPorColumna[nombreCampoColumna] = valoresUnicos.size;
      }

      let objetoProbabilidades: any = {};
      for (let i = 0; i < clases.length; i++) {
        objetoProbabilidades[clases[i]] = {
          probabilidadFrecuencia: objetoConteo[clases[i]].frecuencia / datosTrain.length,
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
            datosTrain.map((arr) => arr[parseInt(columna.split(' ')[1]) - 1]),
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

      // let resultado: any = {};
      // for (let i = 0; i < clases.length; i++) {
      //   resultado = {
      //     ...resultado,
      //     [clases[i]]: { probabilidad: 0 },
      //   };
      // }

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
      for (let i = 0; i < datosTest.length; i++) {
        const fila = datosTest[i];
        const claseReal = this.claseObjetivo === 1 ? fila[fila.length - 1] : fila[0];
        const { clasePredicha, resultados } = predecir(fila);
        this.resultadosPrediccion.push({ instancia: i, claseReal, clasePredicha });
        if (clasePredicha === claseReal) correctos++;
        total++;
      }

      console.log('Precisión: ', correctos / datosTest.length);
    } else {
      // ###################################
      //      Camino mixto/continuo
      // ###################################
      let rawData: string[][];
      fileid === 1
        ? (rawData = this.rawData1.filter((_, index) => index !== 0))
        : (rawData = this.rawData2.filter((_, index) => index !== 0));
      const claseObjetivoPos = this.claseObjetivo === 1 ? rawData[0].length - 1 : 0;
      // Aplicamos la división estratificada en lugar del sort aleatorio simple
      // Esto garantiza que cada clase quede representada en la misma proporción en train y test
      const { train: filasTrain, test: filasTest } = dividirEstratificado(
        rawData,
        parseFloat(porcentajeEntrenamiento),
        this.claseObjetivo,
      );

      const conteoClasesTrain: any = {};
      for (const fila of filasTrain) {
        const clase = this.claseObjetivo === 1 ? fila[fila.length - 1] : fila[0];
        conteoClasesTrain[clase] = (conteoClasesTrain[clase] ?? 0) + 1;
      }

      const conteoClasesTest: any = {};
      for (const fila of filasTest) {
        const clase = this.claseObjetivo === 1 ? fila[fila.length - 1] : fila[0];
        conteoClasesTest[clase] = (conteoClasesTest[clase] ?? 0) + 1;
      }

      let correctos = 0;

      for (let i = 0; i < filasTest.length; i++) {
        const filaParaEvaluar: string[][] = [...filasTrain, filasTest[i]];
        const scoresEvaluacion = this.obtenerFuncionDensidad(
          fileid,
          modoCategorico,
          claseObjetivoPos,
          filaParaEvaluar,
        );
        const scoresInstancia = scoresEvaluacion[scoresEvaluacion.length - 1].scores;
        const clasePredicha = Object.entries(scoresInstancia).sort(
          (a, b) => (b[1] as number) - (a[1] as number),
        )[0][0];
        const claseReal = filasTest[i][claseObjetivoPos];

        this.resultadosPrediccion.push({
          instancia: filasTrain.length + i,
          claseReal,
          clasePredicha,
        });

        if (clasePredicha === claseReal) correctos++;
      }
      console.log('Precisión: ', correctos / filasTest.length);
    }
  }
  // =============================================================================
  // ==========================  EVALUACIÓN CRUZADA  =============================
  // =============================================================================
  realizarEntrenamientoKFold(fileid: 1 | 2, modoCategorico: boolean) {
    this.resultadosPrediccion = [];

    // Obtenemos los valores de KVeces, y vemos si se va a
    const intervaloDiscretizacion = this.formulario.value.intervaloDiscretizacion;
    const kVeces = this.formulario.value.kVeces;
    // Validar que exista un valor
    if (!kVeces) {
      console.error('El número de folds no se encuentra definido');
      return;
    }

    const k = parseInt(kVeces);
    // Flujo categorico
    if (modoCategorico) {
      //Obtenemos la matriz discretizada
      const matrizDiscretizada = this.obtenerMatrizDiscretizada(fileid);

      if (!matrizDiscretizada) {
        console.error('La matriz discretizada no se encuentra definida');
        return;
      }

      // Mezclo las filas de la matriz, lo hago porque en veces el dataset viene ordenado y salen frecuencias cero
      matrizDiscretizada.sort(() => Math.random() - 0.5);

      const clases = Array.from(this.obtenerCategorias(fileid));
      const tamanoFold = Math.floor(matrizDiscretizada.length / k); // Calcular el tamaño de cada fold

      let valoresUnicosPorColumna: any = {};
      for (let columnas = 0; columnas < matrizDiscretizada[0].length - 1; columnas++) {
        const nombreCampoColumna = 'Columna ' + (columnas + 1);
        const valoresUnicos = new Set(matrizDiscretizada.map((arr) => arr[columnas]));
        valoresUnicosPorColumna[nombreCampoColumna] = valoresUnicos.size;
      }

      let precisionTotal = 0;
      this.resultadosPrediccion = [];

      // Empezar con la validación cruzada fol validación = folds[i], folds training= folds[<>1]
      for (let fold = 0; fold < k; fold++) {
        // Definimos el rango de cada fold
        const inicioTest = fold * tamanoFold;
        const finTest = fold === k - 1 ? matrizDiscretizada.length : inicioTest + tamanoFold;

        // Extraemos los datos
        // Aqui debería de ir la llamada a la función de selecciónAleatoria.....
        // Pues aqui se separan los datos
        const datosTrain = [
          ...matrizDiscretizada.slice(0, inicioTest),
          ...matrizDiscretizada.slice(finTest),
        ];
        const datosTest = matrizDiscretizada.slice(inicioTest, finTest);

        // Conteo de frecuencias sobre train
        let objetoConteo: any = {};
        for (let i = 0; i < clases.length; i++) {
          objetoConteo = {
            ...objetoConteo,
            [clases[i]]: { frecuencia: 0 },
          };
        }

        const datos = datosTrain.map((arr) =>
          this.claseObjetivo === 1 ? arr[arr.length - 1] : arr[0],
        );

        for (let i = 0; i < datosTrain.length; i++) {
          objetoConteo[datos[i]]['frecuencia']++;
        }

        for (let columnas = 0; columnas < datosTrain[0].length - 1; columnas++) {
          for (let filas = 0; filas < datosTrain.length; filas++) {
            const nombreCampoColumna = 'Columna ' + (columnas + 1);
            const nombreCampoCategoria = datosTrain[filas][columnas];
            const nombreClase =
              this.claseObjetivo === 1
                ? datosTrain[filas][datosTrain[filas].length - 1]
                : datosTrain[filas][0];

            if (!objetoConteo[nombreClase][nombreCampoColumna])
              objetoConteo[nombreClase][nombreCampoColumna] = {};
            if (!objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria])
              objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria] = 0;

            objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria]++;
          }
        }

        // Probabilidades con suavizado de Laplace
        let objetoProbabilidades: any = {};
        for (let i = 0; i < clases.length; i++) {
          objetoProbabilidades = {
            ...objetoProbabilidades,
            [clases[i]]: {
              probabilidadFrecuencia: objetoConteo[clases[i]].frecuencia / datosTrain.length,
            },
          };
        }

        for (const [nombreClase, dataClase] of Object.entries(objetoConteo)) {
          const claseInfo = dataClase as any;

          for (const columna in valoresUnicosPorColumna) {
            const k_laplace = valoresUnicosPorColumna[columna];

            if (!claseInfo[columna]) claseInfo[columna] = {};

            const valoresUnicos = new Set(
              datosTrain.map((arr) => arr[parseInt(columna.split(' ')[1]) - 1]),
            );

            if (!objetoProbabilidades[nombreClase][columna]) {
              objetoProbabilidades[nombreClase][columna] = {};
            }

            valoresUnicos.forEach((valorCategoria: any) => {
              const conteo = claseInfo[columna][valorCategoria] ?? 0;
              const probabilidad = (conteo + 1) / (claseInfo.frecuencia + k_laplace);
              objetoProbabilidades[nombreClase][columna][valorCategoria] = probabilidad;
            });
          }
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

          const clasePredicha = Object.entries(resultados).sort(
            (a, b) => (b[1] as number) - (a[1] as number),
          )[0][0];

          return { clasePredicha, resultados };
        }

        let correctos = 0;
        for (let i = 0; i < datosTest.length; i++) {
          const fila = datosTest[i];
          const claseReal = this.claseObjetivo === 1 ? fila[fila.length - 1] : fila[0];
          const { clasePredicha } = predecir(fila);

          this.resultadosPrediccion.push({
            instancia: inicioTest + i,
            claseReal,
            clasePredicha,
          });

          if (clasePredicha === claseReal) correctos++;
        }

        const precisionFold = correctos / datosTest.length;
        precisionTotal += precisionFold;
        console.log(`Fold ${fold + 1}/${k} → precisión: ${(precisionFold * 100).toFixed(2)}%`);
      }
      console.log(`Precisión media (${k}-fold CV): ${((precisionTotal / k) * 100).toFixed(2)}%`);
      return;
    }
    // ##############################
    //      Flujo mixto/continuo
    // ##############################
    let rawData: string[][];
    fileid === 1
      ? (rawData = this.rawData1.filter((_, index) => index !== 0))
      : (rawData = this.rawData2.filter((_, index) => index !== 0));
    // Mezclo las filas igual que en el camino categórico
    rawData.sort(() => Math.random() - 0.5);

    const tamanoFold = Math.floor(rawData.length / k);
    let precisionTotal = 0;
    const claseObjetivoPos = this.claseObjetivo === 1 ? rawData[0].length - 1 : 0;

    for (let fold = 0; fold < k; fold++) {
      const inicioTest = fold * tamanoFold;
      const finTest = fold === k - 1 ? rawData.length : inicioTest + tamanoFold;

      // Por cada iteración separamos en subconjuntos los datos training y validatioln
      const filasTrain: string[][] = [...rawData.slice(0, inicioTest), ...rawData.slice(finTest)];
      const filasTest: string[][] = rawData.slice(inicioTest, finTest);

      let correctos = 0;

      for (let i = 0; i < filasTest.length; i++) {
        // Paso la fila de test junto con train para que obtenerFuncionDensidad
        // calcule desde train pero evalúe f(x) en el valor de test
        const filaParaEvaluar: string[][] = [...filasTrain, filasTest[i]];
        const scoresEvaluacion = this.obtenerFuncionDensidad(
          fileid,
          modoCategorico,
          claseObjetivoPos,
          filaParaEvaluar,
        );

        // El score de la instancia de test es el último elemento del resultado
        const scoresInstancia = scoresEvaluacion[scoresEvaluacion.length - 1].scores;

        const clasePredicha = Object.entries(scoresInstancia).sort(
          (a, b) => (b[1] as number) - (a[1] as number),
        )[0][0];

        const claseReal = filasTest[i][claseObjetivoPos];
        this.resultadosPrediccion.push({
          instancia: inicioTest + i,
          claseReal,
          clasePredicha,
        });
        if (clasePredicha === claseReal) correctos++;
      }

      const precisionFold = correctos / filasTest.length;
      precisionTotal += precisionFold;
      console.log(`Fold ${fold + 1}/${k} → precisión: ${(precisionFold * 100).toFixed(2)}%`);
    }

    console.log(`Precisión media (${k}-fold CV): ${((precisionTotal / k) * 100).toFixed(2)}%`);
  }

  obtenerMatrizConfusion(): {
    categorias: string[];
    matriz: number[][];
    totalesFila: number[];
    totalesColumna: number[];
    metricas: { categoria: string; precision: number; recall: number; f1: number }[];
    exactitudGlobal: number;
  } {
    const categorias = Array.from(
      new Set(this.resultadosPrediccion.flatMap((r) => [r.claseReal, r.clasePredicha])),
    ).sort();

    const n = categorias.length;
    const matriz: number[][] = Array.from({ length: n }, () => Array(n).fill(0));

    for (const r of this.resultadosPrediccion) {
      const i = categorias.indexOf(r.claseReal);
      const j = categorias.indexOf(r.clasePredicha);
      matriz[i][j]++;
    }

    const totalesFila = matriz.map((fila) => fila.reduce((a, b) => a + b, 0));
    const totalesColumna = categorias.map((_, j) => matriz.reduce((sum, fila) => sum + fila[j], 0));

    const metricas = categorias.map((cat, i) => {
      const tp = matriz[i][i];
      const fp = matriz.reduce((sum, fila, fi) => sum + (fi !== i ? fila[i] : 0), 0);
      const fn = matriz[i].reduce((sum, val, ji) => sum + (ji !== i ? val : 0), 0);
      const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
      const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
      return { categoria: cat, precision, recall, f1 };
    });

    const correctos = categorias.reduce((sum, _, i) => sum + matriz[i][i], 0);
    const exactitudGlobal = correctos / this.resultadosPrediccion.length;

    return { categorias, matriz, totalesFila, totalesColumna, metricas, exactitudGlobal };
  }
  entrenamientoSimpleExterno(modoCategorico: boolean) {
    const resultados: resultadoPrediccion[] = [];

    // Flujo categorico
    if (modoCategorico) {
      // La misma implementación de entrenamiento simple
      // Se disretizan amnbos datasets
      const matrizTrain = this.obtenerMatrizDiscretizada(1);
      const matrizTest = this.obtenerMatrizDiscretizada(2);

      if (!matrizTrain || !matrizTest) {
        console.error('Matrices discretizadas no se encuentran definidas');
        return;
      }

      // Los dos datos tienen los mismos metadatos, así que capturamos las categorias una vez
      const clases = Array.from(this.obtenerCategorias(1));

      let objetoConteo: any = {};
      for (let i = 0; i < clases.length; i++) {
        objetoConteo = { ...objetoConteo, [clases[i]]: { frecuencia: 0 } };
      }

      const datos = matrizTrain.map((arr) =>
        this.claseObjetivo === 1 ? arr[arr.length - 1] : arr[0],
      );

      for (let i = 0; i < matrizTrain.length; i++) {
        objetoConteo[datos[i]]['frecuencia']++;
      }

      for (let columnas = 0; columnas < matrizTrain[0].length - 1; columnas++) {
        for (let filas = 0; filas < matrizTrain.length; filas++) {
          const nombreCampoColumna = 'Columna ' + (columnas + 1);
          const nombreCampoCategoria = matrizTrain[filas][columnas];
          const nombreClase =
            this.claseObjetivo === 1
              ? matrizTrain[filas][matrizTrain[filas].length - 1]
              : matrizTrain[filas][0];

          if (!objetoConteo[nombreClase][nombreCampoColumna])
            objetoConteo[nombreClase][nombreCampoColumna] = {};
          if (!objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria])
            objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria] = 0;

          objetoConteo[nombreClase][nombreCampoColumna][nombreCampoCategoria]++;
        }
      }

      // Obtener todos los valores posibles de esa columna
      let valoresUnicosPorColumna: any = {};
      for (let columnas = 0; columnas < matrizTrain[0].length - 1; columnas++) {
        const nombreCampoColumna = 'Columna ' + (columnas + 1);
        const valoresUnicos = new Set(matrizTrain.map((arr) => arr[columnas]));
        valoresUnicosPorColumna[nombreCampoColumna] = valoresUnicos.size;
      }

      // Crear estructura en probabilidades
      let objetoProbabilidades: any = {};
      for (let i = 0; i < clases.length; i++) {
        objetoProbabilidades = {
          ...objetoProbabilidades,
          [clases[i]]: {
            probabilidadFrecuencia: objetoConteo[clases[i]].frecuencia / matrizTrain.length,
          },
        };
      }

      // Realizar el conteo !!!
      for (const [nombreClase, dataClase] of Object.entries(objetoConteo)) {
        const claseInfo = dataClase as any;
        for (const columna in valoresUnicosPorColumna) {
          const k = valoresUnicosPorColumna[columna];
          if (!claseInfo[columna]) claseInfo[columna] = {};

          const valoresUnicos = new Set(
            matrizTrain.map((arr) => arr[parseInt(columna.split(' ')[1]) - 1]),
          );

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
        const clasePredicha = Object.entries(resultados).sort(
          (a, b) => (b[1] as number) - (a[1] as number),
        )[0][0];
        return { clasePredicha, resultados };
      }

      // Predecir sobre rawData2 completop
      let correctos = 0;
      for (let i = 0; i < matrizTest.length; i++) {
        const fila = matrizTest[i];
        const claseReal = this.claseObjetivo === 1 ? fila[fila.length - 1] : fila[0];
        const { clasePredicha } = predecir(fila);
        resultados.push({ instancia: i, claseReal, clasePredicha });
        if (clasePredicha === claseReal) correctos++;
      }

      console.log('Precisión externo categórico:', correctos / matrizTest.length);
      this.resultadosPrediccion = resultados;
    } else {
      // Flujo continuo/mixto
      const filasTrain = this.rawData1.filter((_, index) => index !== 0);
      const filasTest = this.rawData2.filter((_, index) => index !== 0);
      const claseObjetivoPos = this.claseObjetivo === 1 ? this.rawData2[0].length - 1 : 0;

      let correctos = 0;
      for (let i = 0; i < filasTest.length; i++) {
        const filaParaEvaluar: string[][] = [...filasTrain, filasTest[i]];
        const scoresEvaluacion = this.obtenerFuncionDensidad(
          1,
          modoCategorico,
          claseObjetivoPos,
          filaParaEvaluar,
        );
        const scoresInstancia = scoresEvaluacion[scoresEvaluacion.length - 1].scores;

        // Comparar cual es el resultado más alto
        const clasePredicha = Object.entries(scoresInstancia).sort(
          (a, b) => (b[1] as number) - (a[1] as number),
        )[0][0];

        // esto fue lo que cambio jorge para que agarrara la clase real correcta
        const claseReal =
          this.claseObjetivo === 1 ? filasTest[i][filasTest[i].length - 1] : filasTest[i][0];
        resultados.push({ instancia: i, claseReal, clasePredicha });
        if (clasePredicha === claseReal) correctos++;
      }

      console.log('Precisión externo continuo:', correctos / filasTest.length);
      this.resultadosPrediccion = resultados;
    }
  }
}
