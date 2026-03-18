import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
interface matrizConfusion {
  ID: number;
  ValorReal: string;
  ValorPredicho: string;
  precision: boolean;
  recall: boolean;
  resultado: 'TP' | 'TN' | 'FP' | 'FN';
}
interface dataSetMapeado {
  ID: number;
  columnas: {
    nombre: string;
    valor: number[];
  };
  clase: any;
}
@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  File: string = '';
  Intervalos: number = 0;
  loadFile(file: any) {}
  hazloTodo() {
    this.validateFile(this.File);
    this.mapearFile(this.File);
    this.discretizeData(this.Intervalos);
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
