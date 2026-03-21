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
  rawData: string[][] = [];
  file: File | null = null;

  private fb = inject(FormBuilder);
  formulario = this.fb.group({
    intervaloDiscretizacion: ['', [Validators.required]],
  });

  // Función que se ejecuta al seleccionar un archivo para obtener el objeto File y almacenarlo en la variable global
  onFileSelected(event: Event) {
    const target = event.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      this.file = target.files[0];
      console.log('Archivo cargado en memoria:', this.file.name);
    }
  }

  // Función para procesar el archivo CSV, mapearlo, validar su formato y vacíos
  loadFile() {
    if (!this.file) {
      console.error('No se ha seleccionado ningún archivo.');
      return;
    }
    Papa.parse(this.file, {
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
        if (this.validateFile(data)) {
          console.log('Archivo valido');
          this.rawData = data;
        } else {
          console.error('Archivo no valido, no es .csv o tiene datos faltantes.');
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

  validateFile(file: any): boolean {
    console.log('Validando archivo...');
    if (this.validateVacios(file) && this.validateFormat(file)) {
      return true;
    }
    return false;
  }

  validateFormat(file: any): boolean {
    return true;
  }

  validateVacios(file: any): boolean {
    for (let i = 0; i < file.length; i++) {
      for (let j = 0; j < file[i].length; j++) {
        if (
          file[i][j] === null ||
          file[i][j] === undefined ||
          file[i][j].toString().trim() === ''
        ) {
          console.log('Se encontro un dato vacio');
          return false;
        }
      }
    }
    return true;
  }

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
