import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  Intervalos: number = 0;
  rawData: string[][] = [];
  file: File | null = null;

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
      header: false,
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

        // Asignamos el resultado a la variable global
        this.rawData = data;
        this.validateFile(this.rawData);
        console.log('Archivo parseado', this.rawData);
      },
      error: (error) => {
        console.error('Error al leer el archivo.', error);
      },
    });
  }

  validateFile(file: any) {
    this.validateFormat(file);
    this.validateVacios(file);
  }
  mapearFile(file: any) {
    // Aquí se mapearía el archivo a una estructura de datos adecuada para su procesamiento posterior.
  }
  validateFormat(file: any) {}
  validateVacios(file: any) {}

  discretizeData(intervalos: number) {}
}
