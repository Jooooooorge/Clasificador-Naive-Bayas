import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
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
  imports: [FormsModule, ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  Intervalos: number = 0;
  claseObjetivo: number = 0; // 0 para la primera columna, 1 para la ultima columna

  rawData1: string[][] = [];
  rawData2: string[][] = [];

  file1Status: number = 0; // 0 para no cargado, 1 para cargado correctamente, 2 para error
  file2Status: number = 0; // 0 para no cargado, 1 para cargado correctamente, 2 para error

  errorMessage1: string = '';
  errorMessage2: string = '';

  private fb = inject(FormBuilder);
  formulario = this.fb.group({
    intervaloDiscretizacion: ['', [Validators.required]],
  });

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
            // Entonces creamos un header generico Categoria N, Categoria N + 1, etc
            const basicHeader = firstRow.map((_, index) => `Categoria ${index + 1}`);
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
            console.log('Archivo parseado', this.rawData2);
          }
        } else {
          if (fileId === 1) {
            this.file1Status = 2; // Archivo con error
          } else {
            this.file2Status = 2; // Archivo con error
          }
          return;
        }
        console.log('Archivo parseado', this.rawData);
        // Para depurar y verificar el valor
        console.log(this.obtenerMatrizDiscretizada());
      },
      error: (error) => {
        console.error('Error al leer el archivo.', error);
      },
    });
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
  discretizeData(intervalos: number) {}

  obtenerCategorias() {
    // Asumo que la clase a predecir se encuentra en la última columna del dataset
    return new Set(this.rawData.map((d) => d[d.length - 1]).filter((_, index) => index !== 0));
  }

  obtenerValorDiscretizado(rangoIntervalo: number, min: number, variableContinua: number) {
    const numeroCategorias = Array.from(this.obtenerCategorias()).length;
    let limiteInferior = min;

    for (let i = 0; i < numeroCategorias; i++) {
      let limiteSuperior = limiteInferior + rangoIntervalo;

      if (variableContinua >= limiteInferior && variableContinua < limiteSuperior) {
        return 'Categoría ' + (i + 1);
      }

      limiteInferior = limiteSuperior;
    }

    // Si es mayor al último rango
    return 'Categoría ' + numeroCategorias;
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

  obtenerMatrizDiscretizada() {
    // La verdad no estoy muy seguro de si se tenga que hacer así, pero bueno, será una buena base, aún tengo mis dudas
    const categorias = Array.from(this.obtenerCategorias());
    const numeroCategorias = categorias.length;

    let matrizDiscretizada: any[] = [];
    let min = 0;
    let max = 0;
    let rangoIntervalo = 0;
    let columna: any[] = [];

    for (let columnas = 0; columnas < this.rawData[columnas].length; columnas++) {
      // Filas de la matriz
      // Hago esto para obtener como arreglo separados las columnas de la matriz, facilita los cálculos
      // También clasifica el tipo si es continua las transforma a número sino me retorna el string
      // El filter nada más lo utilizo para que no me retorne las cabeceras que vienen en la matriz original que están al inicio (0)
      columna = this.rawData
        .map((d) => (Number(d[columnas]) ? Number(d[columnas]) : d[columnas]))
        .filter((_, index) => index !== 0);

      if (columna.every((elemento) => Number(elemento))) {
        min = Math.min(...(columna as number[]));
        max = Math.max(...(columna as number[]));
        rangoIntervalo = (max - min) / numeroCategorias;

        console.log(min, ',', max, ',', rangoIntervalo);
        console.log(columna);

        let columnaDiscretizada = columna.map((elemento, index) => {
          return (columna[index] = this.obtenerValorDiscretizado(rangoIntervalo, min, elemento));
        });
        matrizDiscretizada.push(columnaDiscretizada);
      } else {
        matrizDiscretizada.push(columna);
      }
    }

    return this.obtenerTraspuesta(matrizDiscretizada);
  }
}
