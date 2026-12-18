// NIGHT RACE - 100 araçlık galeri verisi
// NOT: Teknik değerler genel kaynaklardan derlenmiş YAKLAŞIK değerlerdir.
// Pazar, motor versiyonu ve model yılına göre fabrika değerleri farklılık gösterebilir.
// `est: true` olan araçların değerleri doğrulanamadığı için tahmini kabul edilmelidir.

export type CarClass = "Kompakt" | "Sedan" | "SUV" | "Van" | "Pickup" | "Spor" | "Süper" | "Klasik";
export type Fuel = "Benzin" | "Dizel" | "Hibrit" | "Elektrik";
export type Drive = "FWD" | "RWD" | "AWD";

export interface CarSpec {
  id: string;
  brand: string;
  model: string;
  year: number;
  engine: string; // motor tipi
  displacement: string; // motor hacmi
  fuel: Fuel;
  hp: number;
  nm: number;
  vmax: number; // km/h
  zero: number; // 0-100 km/h (sn)
  gearbox: string;
  drive: Drive;
  mass: number; // kg
  turbo: boolean;
  cls: CarClass;
  color: string;
  est?: boolean;
}

type Raw = {
  b: string; m: string; y: number; d: string; e: string; f: Fuel;
  hp: number; nm: number; v: number; z: number; g: string; dr: Drive;
  kg: number; tu: boolean; cl: CarClass; est?: boolean;
};

const BRAND_COLOR: Record<string, string> = {
  "ALFA ROMEO": "#8f0f1c", AUDI: "#7d8590", BMW: "#1c3f7a", "CITROËN": "#c9302c",
  DACIA: "#b8a25a", FERRARI: "#d4001a", FIAT: "#a3121d", FORD: "#1d4e89",
  HONDA: "#2f2f35", HYUNDAI: "#0f3d75", "MERCEDES-BENZ": "#c9ced6", NISSAN: "#8a0d12",
  OPEL: "#d7b200", PEUGEOT: "#1f2a44", PORSCHE: "#c3a24b", RENAULT: "#e6c200",
  SEAT: "#d64a1a", "ŠKODA": "#2f7d32", TOYOTA: "#b00020", VOLKSWAGEN: "#1b4f8a",
};

const RAW: Raw[] = [
  // ALFA ROMEO
  { b: "ALFA ROMEO", m: "Giulia Quadrifoglio", y: 2016, d: "2.9 L", e: "V6 Twin Turbo", f: "Benzin", hp: 510, nm: 600, v: 307, z: 3.9, g: "8 Otomatik", dr: "RWD", kg: 1720, tu: true, cl: "Spor" },
  { b: "ALFA ROMEO", m: "Stelvio", y: 2017, d: "2.0 L", e: "Turbo", f: "Benzin", hp: 280, nm: 400, v: 230, z: 5.7, g: "8 Otomatik", dr: "AWD", kg: 1780, tu: true, cl: "SUV" },
  { b: "ALFA ROMEO", m: "Giulietta 1.4 TB", y: 2010, d: "1.4 L", e: "TB MultiAir", f: "Benzin", hp: 170, nm: 250, v: 216, z: 8.7, g: "6 Manuel", dr: "FWD", kg: 1380, tu: true, cl: "Kompakt" },
  { b: "ALFA ROMEO", m: "159 1.9 JTDM", y: 2005, d: "1.9 L", e: "JTDM Common Rail", f: "Dizel", hp: 150, nm: 320, v: 210, z: 9.5, g: "6 Manuel", dr: "FWD", kg: 1500, tu: true, cl: "Sedan", est: true },
  { b: "ALFA ROMEO", m: "Tonale", y: 2022, d: "1.5 L", e: "Hibrit MHEV", f: "Hibrit", hp: 160, nm: 260, v: 205, z: 8.5, g: "7 DCT", dr: "FWD", kg: 1500, tu: true, cl: "SUV" },

  // AUDI
  { b: "AUDI", m: "A3 8V 1.6 TDI", y: 2013, d: "1.6 L", e: "TDI", f: "Dizel", hp: 110, nm: 250, v: 196, z: 10.9, g: "6 Manuel", dr: "FWD", kg: 1290, tu: true, cl: "Kompakt" },
  { b: "AUDI", m: "A4 B9 2.0 TDI", y: 2016, d: "2.0 L", e: "TDI", f: "Dizel", hp: 150, nm: 320, v: 224, z: 8.5, g: "7 S tronic", dr: "FWD", kg: 1500, tu: true, cl: "Sedan" },
  { b: "AUDI", m: "A6 C7 3.0 TDI", y: 2014, d: "3.0 L", e: "V6 TDI", f: "Dizel", hp: 272, nm: 600, v: 250, z: 5.3, g: "8 Tiptronic", dr: "AWD", kg: 1870, tu: true, cl: "Sedan" },
  { b: "AUDI", m: "RS6 Avant C8", y: 2020, d: "4.0 L", e: "V8 TFSI Biturbo", f: "Benzin", hp: 600, nm: 800, v: 305, z: 3.6, g: "8 Tiptronic", dr: "AWD", kg: 2100, tu: true, cl: "Spor" },
  { b: "AUDI", m: "Q7", y: 2015, d: "3.0 L", e: "V6 TDI", f: "Dizel", hp: 272, nm: 600, v: 230, z: 6.3, g: "8 Tiptronic", dr: "AWD", kg: 2100, tu: true, cl: "SUV" },

  // BMW
  { b: "BMW", m: "3 Serisi E46 320i", y: 2000, d: "2.2 L", e: "I6", f: "Benzin", hp: 170, nm: 210, v: 230, z: 8.0, g: "5 Manuel", dr: "RWD", kg: 1400, tu: false, cl: "Sedan" },
  { b: "BMW", m: "3 Serisi F30 320i ED", y: 2012, d: "2.0 L", e: "TwinPower Turbo", f: "Benzin", hp: 184, nm: 270, v: 235, z: 7.0, g: "8 Otomatik", dr: "RWD", kg: 1500, tu: true, cl: "Sedan" },
  { b: "BMW", m: "5 Serisi E60 520d", y: 2007, d: "2.0 L", e: "Diesel TwinPower", f: "Dizel", hp: 177, nm: 400, v: 232, z: 8.1, g: "6 Otomatik", dr: "RWD", kg: 1690, tu: true, cl: "Sedan" },
  { b: "BMW", m: "5 Serisi G30 520i", y: 2017, d: "2.0 L", e: "TwinPower Turbo", f: "Benzin", hp: 184, nm: 300, v: 235, z: 7.6, g: "8 Otomatik", dr: "RWD", kg: 1700, tu: true, cl: "Sedan" },
  { b: "BMW", m: "M5 F90", y: 2018, d: "4.4 L", e: "V8 TwinPower Turbo", f: "Benzin", hp: 600, nm: 750, v: 305, z: 3.3, g: "8 Otomatik", dr: "AWD", kg: 1900, tu: true, cl: "Spor" },

  // CITROËN
  { b: "CITROËN", m: "C-Elysée 1.6 HDi", y: 2012, d: "1.6 L", e: "HDi", f: "Dizel", hp: 92, nm: 230, v: 180, z: 12.9, g: "5 Manuel", dr: "FWD", kg: 1200, tu: true, cl: "Sedan" },
  { b: "CITROËN", m: "C4 Cactus", y: 2014, d: "1.6 L", e: "BlueHDi", f: "Dizel", hp: 100, nm: 254, v: 185, z: 11.3, g: "5 Manuel", dr: "FWD", kg: 1200, tu: true, cl: "Kompakt" },
  { b: "CITROËN", m: "C5 Aircross", y: 2018, d: "1.5 L", e: "BlueHDi", f: "Dizel", hp: 130, nm: 300, v: 200, z: 10.5, g: "8 Otomatik", dr: "FWD", kg: 1500, tu: true, cl: "SUV" },
  { b: "CITROËN", m: "Berlingo 1.5 BlueHDi", y: 2018, d: "1.5 L", e: "BlueHDi", f: "Dizel", hp: 100, nm: 250, v: 165, z: 13.5, g: "6 Manuel", dr: "FWD", kg: 1500, tu: true, cl: "Van" },
  { b: "CITROËN", m: "Saxo VTS", y: 1996, d: "1.6 L", e: "16V", f: "Benzin", hp: 120, nm: 150, v: 200, z: 8.9, g: "5 Manuel", dr: "FWD", kg: 950, tu: false, cl: "Kompakt", est: true },

  // DACIA
  { b: "DACIA", m: "Duster 1.5 dCi", y: 2018, d: "1.5 L", e: "dCi", f: "Dizel", hp: 115, nm: 260, v: 170, z: 11.8, g: "6 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "SUV" },
  { b: "DACIA", m: "Sandero Stepway 0.9 TCe", y: 2017, d: "0.9 L", e: "TCe", f: "Benzin", hp: 90, nm: 140, v: 175, z: 12.1, g: "5 Manuel", dr: "FWD", kg: 1100, tu: true, cl: "Kompakt" },
  { b: "DACIA", m: "Logan MCV", y: 2014, d: "1.5 L", e: "dCi", f: "Dizel", hp: 90, nm: 220, v: 165, z: 13.7, g: "5 Manuel", dr: "FWD", kg: 1220, tu: true, cl: "Sedan", est: true },
  { b: "DACIA", m: "Jogger 1.0 TCe", y: 2022, d: "1.0 L", e: "TCe", f: "Benzin", hp: 110, nm: 200, v: 175, z: 11.5, g: "6 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Van", est: true },
  { b: "DACIA", m: "Lodgy", y: 2012, d: "1.5 L", e: "dCi", f: "Dizel", hp: 90, nm: 200, v: 165, z: 13.5, g: "5 Manuel", dr: "FWD", kg: 1400, tu: true, cl: "Van", est: true },

  // FERRARI
  { b: "FERRARI", m: "458 Italia", y: 2009, d: "4.5 L", e: "V8", f: "Benzin", hp: 570, nm: 540, v: 325, z: 3.4, g: "7 DCT", dr: "RWD", kg: 1380, tu: false, cl: "Süper" },
  { b: "FERRARI", m: "488 Pista", y: 2018, d: "3.9 L", e: "V8 Twin Turbo", f: "Benzin", hp: 720, nm: 770, v: 340, z: 2.85, g: "7 DCT", dr: "RWD", kg: 1385, tu: true, cl: "Süper" },
  { b: "FERRARI", m: "F8 Tributo", y: 2019, d: "3.9 L", e: "V8 Twin Turbo", f: "Benzin", hp: 720, nm: 770, v: 340, z: 2.9, g: "7 DCT", dr: "RWD", kg: 1435, tu: true, cl: "Süper" },
  { b: "FERRARI", m: "SF90 Stradale", y: 2019, d: "4.0 L", e: "V8 Hibrit (PHEV)", f: "Hibrit", hp: 1000, nm: 800, v: 340, z: 2.5, g: "8 DCT", dr: "AWD", kg: 1570, tu: true, cl: "Süper" },
  { b: "FERRARI", m: "LaFerrari", y: 2013, d: "6.3 L", e: "V12 HY-KERS", f: "Hibrit", hp: 963, nm: 900, v: 350, z: 2.4, g: "7 DCT", dr: "RWD", kg: 1255, tu: false, cl: "Süper" },

  // FIAT
  { b: "FIAT", m: "Egea 1.3 MultiJet", y: 2016, d: "1.3 L", e: "MultiJet", f: "Dizel", hp: 95, nm: 320, v: 180, z: 12.5, g: "6 Manuel", dr: "FWD", kg: 1250, tu: true, cl: "Sedan", est: true },
  { b: "FIAT", m: "Egea 1.6 MultiJet", y: 2016, d: "1.6 L", e: "MultiJet", f: "Dizel", hp: 120, nm: 320, v: 190, z: 10.5, g: "6 Manuel", dr: "FWD", kg: 1270, tu: true, cl: "Sedan" },
  { b: "FIAT", m: "Linea 1.3 MultiJet", y: 2007, d: "1.3 L", e: "MultiJet", f: "Dizel", hp: 90, nm: 200, v: 180, z: 12.6, g: "5 Manuel", dr: "FWD", kg: 1250, tu: true, cl: "Sedan" },
  { b: "FIAT", m: "Doblo 1.6 MultiJet", y: 2015, d: "1.6 L", e: "MultiJet", f: "Dizel", hp: 105, nm: 280, v: 170, z: 13.2, g: "6 Manuel", dr: "FWD", kg: 1500, tu: true, cl: "Van" },
  { b: "FIAT", m: "Tofaş Şahin 1.6 ie", y: 1994, d: "1.6 L", e: "ie", f: "Benzin", hp: 75, nm: 125, v: 150, z: 15.0, g: "5 Manuel", dr: "RWD", kg: 1050, tu: false, cl: "Klasik", est: true },

  // FORD
  { b: "FORD", m: "Focus MK3 1.6 TDCi", y: 2011, d: "1.6 L", e: "TDCi", f: "Dizel", hp: 115, nm: 285, v: 190, z: 11.2, g: "6 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Kompakt" },
  { b: "FORD", m: "Focus MK4 1.5 EcoBlue", y: 2018, d: "1.5 L", e: "EcoBlue", f: "Dizel", hp: 120, nm: 300, v: 195, z: 10.5, g: "6 Manuel", dr: "FWD", kg: 1350, tu: true, cl: "Kompakt" },
  { b: "FORD", m: "Fiesta 1.4 TDCi", y: 2008, d: "1.4 L", e: "TDCi", f: "Dizel", hp: 70, nm: 160, v: 165, z: 14.5, g: "5 Manuel", dr: "FWD", kg: 1100, tu: false, cl: "Kompakt" },
  { b: "FORD", m: "Mondeo MK4 2.0 TDCi", y: 2007, d: "2.0 L", e: "TDCi", f: "Dizel", hp: 140, nm: 320, v: 205, z: 10.5, g: "6 Manuel", dr: "FWD", kg: 1500, tu: true, cl: "Sedan" },
  { b: "FORD", m: "Mustang GT 5.0", y: 2015, d: "5.0 L", e: "V8 Coyote", f: "Benzin", hp: 450, nm: 529, v: 250, z: 4.3, g: "6 Manuel", dr: "RWD", kg: 1700, tu: false, cl: "Spor" },

  // HONDA
  { b: "HONDA", m: "Civic FC5 1.6 i-VTEC", y: 2016, d: "1.6 L", e: "i-VTEC", f: "Benzin", hp: 125, nm: 157, v: 200, z: 10.2, g: "6 Manuel", dr: "FWD", kg: 1300, tu: false, cl: "Kompakt" },
  { b: "HONDA", m: "Civic EK4 1.6 iES", y: 1999, d: "1.6 L", e: "VTEC", f: "Benzin", hp: 106, nm: 148, v: 190, z: 10.5, g: "5 Manuel", dr: "FWD", kg: 1050, tu: false, cl: "Kompakt", est: true },
  { b: "HONDA", m: "Civic FD6 1.6i VTEC", y: 2008, d: "1.6 L", e: "i-VTEC", f: "Benzin", hp: 120, nm: 153, v: 195, z: 10.7, g: "5 Manuel", dr: "FWD", kg: 1230, tu: false, cl: "Kompakt" },
  { b: "HONDA", m: "Civic FE1 1.5 VTEC Turbo", y: 2017, d: "1.5 L", e: "VTEC Turbo", f: "Benzin", hp: 182, nm: 240, v: 215, z: 8.1, g: "6 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Kompakt" },
  { b: "HONDA", m: "S2000 AP2", y: 2004, d: "2.2 L", e: "F22C VTEC", f: "Benzin", hp: 240, nm: 217, v: 240, z: 6.1, g: "6 Manuel", dr: "RWD", kg: 1260, tu: false, cl: "Spor" },

  // HYUNDAI
  { b: "HYUNDAI", m: "i20 1.4 MPI", y: 2016, d: "1.4 L", e: "MPI", f: "Benzin", hp: 100, nm: 137, v: 175, z: 11.3, g: "5 Manuel", dr: "FWD", kg: 1050, tu: false, cl: "Kompakt" },
  { b: "HYUNDAI", m: "Accent Blue 1.6 CRDi", y: 2014, d: "1.6 L", e: "CRDi", f: "Dizel", hp: 115, nm: 260, v: 190, z: 11.0, g: "6 Manuel", dr: "FWD", kg: 1250, tu: true, cl: "Sedan" },
  { b: "HYUNDAI", m: "Elantra 1.6 D-CVVT", y: 2011, d: "1.6 L", e: "D-CVVT", f: "Benzin", hp: 132, nm: 155, v: 200, z: 10.2, g: "6 Manuel", dr: "FWD", kg: 1270, tu: false, cl: "Sedan" },
  { b: "HYUNDAI", m: "Tucson 1.6 T-GDI", y: 2016, d: "1.6 L", e: "T-GDI", f: "Benzin", hp: 177, nm: 265, v: 200, z: 8.9, g: "7 DCT", dr: "AWD", kg: 1600, tu: true, cl: "SUV" },
  { b: "HYUNDAI", m: "Excel 1.5 GLS", y: 1990, d: "1.5 L", e: "16V", f: "Benzin", hp: 84, nm: 127, v: 170, z: 12.5, g: "5 Manuel", dr: "FWD", kg: 1000, tu: false, cl: "Klasik", est: true },

  // MERCEDES-BENZ
  { b: "MERCEDES-BENZ", m: "C180 W204 Kompressor", y: 2008, d: "1.8 L", e: "Kompresörlü", f: "Benzin", hp: 156, nm: 250, v: 225, z: 9.0, g: "7 Otomatik", dr: "RWD", kg: 1500, tu: true, cl: "Sedan" },
  { b: "MERCEDES-BENZ", m: "C200d W205 AMG", y: 2016, d: "2.0 L", e: "OM654 Diesel", f: "Dizel", hp: 136, nm: 360, v: 215, z: 8.2, g: "9 Otomatik", dr: "RWD", kg: 1600, tu: true, cl: "Sedan" },
  { b: "MERCEDES-BENZ", m: "E250 CDI W212", y: 2010, d: "2.1 L", e: "CDI", f: "Dizel", hp: 204, nm: 500, v: 240, z: 7.4, g: "7 Otomatik", dr: "RWD", kg: 1700, tu: true, cl: "Sedan" },
  { b: "MERCEDES-BENZ", m: "S400d W223", y: 2021, d: "3.0 L", e: "I6 Diesel MHEV", f: "Dizel", hp: 330, nm: 700, v: 250, z: 5.1, g: "9 Otomatik", dr: "RWD", kg: 2100, tu: true, cl: "Sedan", est: true },
  { b: "MERCEDES-BENZ", m: "G63 AMG", y: 2018, d: "4.0 L", e: "V8 Biturbo", f: "Benzin", hp: 585, nm: 850, v: 220, z: 4.5, g: "9 Otomatik", dr: "AWD", kg: 2500, tu: true, cl: "SUV" },

  // NISSAN
  { b: "NISSAN", m: "Qashqai J11 1.5 dCi", y: 2017, d: "1.5 L", e: "dCi", f: "Dizel", hp: 110, nm: 260, v: 185, z: 11.7, g: "6 Manuel", dr: "FWD", kg: 1400, tu: true, cl: "SUV" },
  { b: "NISSAN", m: "Juke 1.5 dCi", y: 2014, d: "1.5 L", e: "dCi", f: "Dizel", hp: 110, nm: 260, v: 180, z: 11.0, g: "6 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Kompakt" },
  { b: "NISSAN", m: "GT-R R35", y: 2008, d: "3.8 L", e: "V6 Twin Turbo", f: "Benzin", hp: 570, nm: 637, v: 315, z: 2.9, g: "6 DCT", dr: "AWD", kg: 1740, tu: true, cl: "Spor" },
  { b: "NISSAN", m: "Skyline GT-R R34", y: 1999, d: "2.6 L", e: "RB26DETT", f: "Benzin", hp: 280, nm: 392, v: 250, z: 4.9, g: "5 Manuel", dr: "AWD", kg: 1560, tu: true, cl: "Spor" },
  { b: "NISSAN", m: "Navara 2.3 dCi", y: 2015, d: "2.3 L", e: "dCi Biturbo", f: "Dizel", hp: 190, nm: 450, v: 180, z: 10.5, g: "7 Otomatik", dr: "AWD", kg: 2000, tu: true, cl: "Pickup" },

  // OPEL
  { b: "OPEL", m: "Astra J 1.6 CDTI", y: 2012, d: "1.6 L", e: "CDTI", f: "Dizel", hp: 136, nm: 320, v: 205, z: 9.9, g: "6 Manuel", dr: "FWD", kg: 1350, tu: true, cl: "Kompakt" },
  { b: "OPEL", m: "Astra K 1.6 CDTI", y: 2016, d: "1.6 L", e: "CDTI", f: "Dizel", hp: 136, nm: 320, v: 200, z: 10.0, g: "6 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Kompakt" },
  { b: "OPEL", m: "Insignia 1.6 CDTI", y: 2014, d: "1.6 L", e: "CDTI", f: "Dizel", hp: 136, nm: 320, v: 200, z: 10.8, g: "6 Manuel", dr: "FWD", kg: 1500, tu: true, cl: "Sedan" },
  { b: "OPEL", m: "Corsa D 1.3 CDTI", y: 2008, d: "1.3 L", e: "CDTI", f: "Dizel", hp: 90, nm: 200, v: 180, z: 12.5, g: "5 Manuel", dr: "FWD", kg: 1150, tu: true, cl: "Kompakt" },
  { b: "OPEL", m: "Vectra B 2.0 GLS", y: 1996, d: "2.0 L", e: "16V", f: "Benzin", hp: 136, nm: 185, v: 200, z: 9.5, g: "5 Manuel", dr: "FWD", kg: 1250, tu: false, cl: "Sedan", est: true },

  // PEUGEOT
  { b: "PEUGEOT", m: "301 1.6 HDi", y: 2013, d: "1.6 L", e: "HDi", f: "Dizel", hp: 92, nm: 230, v: 180, z: 13.0, g: "5 Manuel", dr: "FWD", kg: 1200, tu: true, cl: "Sedan" },
  { b: "PEUGEOT", m: "206 1.4 HDi", y: 2000, d: "1.4 L", e: "HDi", f: "Dizel", hp: 68, nm: 160, v: 165, z: 14.5, g: "5 Manuel", dr: "FWD", kg: 1050, tu: false, cl: "Kompakt" },
  { b: "PEUGEOT", m: "308 1.5 BlueHDi", y: 2015, d: "1.5 L", e: "BlueHDi", f: "Dizel", hp: 130, nm: 300, v: 200, z: 9.9, g: "6 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Kompakt" },
  { b: "PEUGEOT", m: "3008 1.5 BlueHDi", y: 2017, d: "1.5 L", e: "BlueHDi", f: "Dizel", hp: 130, nm: 300, v: 190, z: 10.5, g: "8 Otomatik", dr: "FWD", kg: 1450, tu: true, cl: "SUV" },
  { b: "PEUGEOT", m: "508 1.5 BlueHDi", y: 2019, d: "1.5 L", e: "BlueHDi", f: "Dizel", hp: 130, nm: 300, v: 200, z: 10.2, g: "8 Otomatik", dr: "FWD", kg: 1450, tu: true, cl: "Sedan" },

  // PORSCHE
  { b: "PORSCHE", m: "911 GT3 RS (992)", y: 2023, d: "4.0 L", e: "Flat-6", f: "Benzin", hp: 525, nm: 465, v: 296, z: 3.0, g: "7 PDK", dr: "RWD", kg: 1450, tu: false, cl: "Süper" },
  { b: "PORSCHE", m: "Taycan Turbo S", y: 2020, d: "Çift Motor", e: "Elektrik AWD", f: "Elektrik", hp: 761, nm: 1050, v: 260, z: 2.6, g: "2 Hız (Tek Hız EV)", dr: "AWD", kg: 2295, tu: false, cl: "Süper" },
  { b: "PORSCHE", m: "Cayenne Turbo GT", y: 2021, d: "4.0 L", e: "V8 Twin Turbo", f: "Benzin", hp: 640, nm: 850, v: 300, z: 3.3, g: "8 Tiptronic", dr: "AWD", kg: 2310, tu: true, cl: "SUV" },
  { b: "PORSCHE", m: "Panamera GTS", y: 2019, d: "4.0 L", e: "V8 Twin Turbo", f: "Benzin", hp: 480, nm: 620, v: 305, z: 3.7, g: "8 PDK", dr: "AWD", kg: 1900, tu: true, cl: "Spor" },
  { b: "PORSCHE", m: "718 Cayman GT4", y: 2019, d: "4.0 L", e: "Flat-6", f: "Benzin", hp: 420, nm: 420, v: 304, z: 4.4, g: "7 PDK", dr: "RWD", kg: 1420, tu: false, cl: "Spor" },

  // RENAULT
  { b: "RENAULT", m: "Megane 4 1.5 dCi", y: 2016, d: "1.5 L", e: "dCi", f: "Dizel", hp: 110, nm: 260, v: 190, z: 10.9, g: "6 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Kompakt" },
  { b: "RENAULT", m: "Clio 4 1.5 dCi", y: 2013, d: "1.5 L", e: "dCi", f: "Dizel", hp: 90, nm: 220, v: 180, z: 12.2, g: "5 Manuel", dr: "FWD", kg: 1150, tu: true, cl: "Kompakt" },
  { b: "RENAULT", m: "Fluence 1.5 dCi", y: 2010, d: "1.5 L", e: "dCi", f: "Dizel", hp: 105, nm: 240, v: 185, z: 11.2, g: "6 Manuel", dr: "FWD", kg: 1350, tu: true, cl: "Sedan" },
  { b: "RENAULT", m: "Symbol 1.5 dCi", y: 2008, d: "1.5 L", e: "dCi", f: "Dizel", hp: 85, nm: 200, v: 170, z: 13.5, g: "5 Manuel", dr: "FWD", kg: 1150, tu: true, cl: "Sedan", est: true },
  { b: "RENAULT", m: "Toros 12 TSW", y: 2020, d: "1.2 L", e: "TSW", f: "Benzin", hp: 115, nm: 190, v: 185, z: 10.5, g: "6 Manuel", dr: "FWD", kg: 1200, tu: true, cl: "Kompakt", est: true },

  // SEAT
  { b: "SEAT", m: "Leon MK3 1.6 TDI", y: 2014, d: "1.6 L", e: "TDI", f: "Dizel", hp: 110, nm: 250, v: 200, z: 10.4, g: "6 Manuel", dr: "FWD", kg: 1290, tu: true, cl: "Kompakt" },
  { b: "SEAT", m: "Leon MK3 1.4 TSI FR", y: 2015, d: "1.4 L", e: "TSI", f: "Benzin", hp: 150, nm: 250, v: 216, z: 8.4, g: "7 DSG", dr: "FWD", kg: 1300, tu: true, cl: "Kompakt" },
  { b: "SEAT", m: "Ibiza 1.0 EcoTSI", y: 2017, d: "1.0 L", e: "EcoTSI", f: "Benzin", hp: 95, nm: 175, v: 180, z: 11.7, g: "5 Manuel", dr: "FWD", kg: 1100, tu: true, cl: "Kompakt" },
  { b: "SEAT", m: "Ateca 1.5 TSI", y: 2016, d: "1.5 L", e: "TSI", f: "Benzin", hp: 150, nm: 250, v: 210, z: 8.8, g: "6 Manuel", dr: "FWD", kg: 1450, tu: true, cl: "SUV" },
  { b: "SEAT", m: "Toledo 1.6 TDI", y: 2014, d: "1.6 L", e: "TDI", f: "Dizel", hp: 105, nm: 250, v: 190, z: 10.9, g: "5 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Sedan" },

  // ŠKODA
  { b: "ŠKODA", m: "Octavia A7 1.6 TDI", y: 2013, d: "1.6 L", e: "TDI", f: "Dizel", hp: 105, nm: 250, v: 200, z: 10.5, g: "5 Manuel", dr: "FWD", kg: 1330, tu: true, cl: "Kompakt" },
  { b: "ŠKODA", m: "Superb B8 1.6 TDI", y: 2015, d: "1.6 L", e: "TDI", f: "Dizel", hp: 120, nm: 250, v: 200, z: 10.6, g: "6 Manuel", dr: "FWD", kg: 1450, tu: true, cl: "Sedan" },
  { b: "ŠKODA", m: "Superb B8 2.0 TDI", y: 2015, d: "2.0 L", e: "TDI", f: "Dizel", hp: 190, nm: 400, v: 235, z: 7.6, g: "7 DSG", dr: "AWD", kg: 1550, tu: true, cl: "Sedan" },
  { b: "ŠKODA", m: "Scala 1.0 TSI", y: 2019, d: "1.0 L", e: "TSI", f: "Benzin", hp: 95, nm: 175, v: 185, z: 11.3, g: "6 Manuel", dr: "FWD", kg: 1200, tu: true, cl: "Kompakt" },
  { b: "ŠKODA", m: "Kodiaq 1.5 TSI", y: 2017, d: "1.5 L", e: "TSI", f: "Benzin", hp: 150, nm: 250, v: 200, z: 9.6, g: "7 DSG", dr: "FWD", kg: 1650, tu: true, cl: "SUV" },

  // TOYOTA
  { b: "TOYOTA", m: "Corolla E210 1.8 Hybrid", y: 2018, d: "1.8 L", e: "Hybrid", f: "Hibrit", hp: 122, nm: 142, v: 180, z: 10.5, g: "eCVT", dr: "FWD", kg: 1350, tu: false, cl: "Kompakt" },
  { b: "TOYOTA", m: "Corolla E160 1.4 D-4D", y: 2013, d: "1.4 L", e: "D-4D", f: "Dizel", hp: 90, nm: 205, v: 175, z: 12.9, g: "6 Manuel", dr: "FWD", kg: 1250, tu: false, cl: "Kompakt" },
  { b: "TOYOTA", m: "Corolla AE101 1.6 GLi", y: 1993, d: "1.6 L", e: "4A-FE", f: "Benzin", hp: 105, nm: 145, v: 190, z: 10.5, g: "5 Manuel", dr: "FWD", kg: 1000, tu: false, cl: "Klasik", est: true },
  { b: "TOYOTA", m: "C-HR 1.8 Hybrid", y: 2017, d: "1.8 L", e: "Hybrid", f: "Hibrit", hp: 122, nm: 142, v: 170, z: 11.0, g: "eCVT", dr: "FWD", kg: 1400, tu: false, cl: "SUV" },
  { b: "TOYOTA", m: "Supra MK4 2JZ", y: 1993, d: "3.0 L", e: "2JZ-GTE Turbo", f: "Benzin", hp: 276, nm: 441, v: 250, z: 4.6, g: "6 Manuel", dr: "RWD", kg: 1510, tu: true, cl: "Spor" },

  // VOLKSWAGEN
  { b: "VOLKSWAGEN", m: "Passat B8 1.6 TDI", y: 2015, d: "1.6 L", e: "TDI", f: "Dizel", hp: 120, nm: 250, v: 200, z: 10.2, g: "6 Manuel", dr: "FWD", kg: 1400, tu: true, cl: "Sedan" },
  { b: "VOLKSWAGEN", m: "Passat B7 1.6 TDI", y: 2010, d: "1.6 L", e: "TDI", f: "Dizel", hp: 105, nm: 250, v: 190, z: 11.2, g: "5 Manuel", dr: "FWD", kg: 1400, tu: true, cl: "Sedan" },
  { b: "VOLKSWAGEN", m: "Golf 7 1.6 TDI", y: 2013, d: "1.6 L", e: "TDI", f: "Dizel", hp: 105, nm: 250, v: 190, z: 11.2, g: "5 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Kompakt" },
  { b: "VOLKSWAGEN", m: "Jetta MK6 1.6 TDI", y: 2011, d: "1.6 L", e: "TDI", f: "Dizel", hp: 105, nm: 250, v: 190, z: 11.4, g: "5 Manuel", dr: "FWD", kg: 1300, tu: true, cl: "Sedan" },
  { b: "VOLKSWAGEN", m: "Polo 6R 1.6 TDI", y: 2012, d: "1.6 L", e: "TDI", f: "Dizel", hp: 90, nm: 230, v: 175, z: 12.9, g: "5 Manuel", dr: "FWD", kg: 1150, tu: true, cl: "Kompakt" },
];

const CLASS_PRICE: Record<CarClass, number> = {
  Kompakt: 8000, Sedan: 15000, SUV: 20000, Van: 14000, Pickup: 22000, Spor: 32000, Süper: 120000, Klasik: 6000,
};

// Sınıfa göre gereken oyuncu seviyesi (kilit sistemi)
export const CLASS_LEVEL: Record<CarClass, number> = {
  Klasik: 1, Kompakt: 1, Van: 3, Sedan: 3, SUV: 5, Pickup: 5, Spor: 8, Süper: 12,
};

export const CLASS_INFO: Record<CarClass, { label: string; desc: string }> = {
  Kompakt: { label: "Kompakt", desc: "Hafif ve çevik şehir arabaları" },
  Sedan: { label: "Sedan", desc: "Dengeli, aile sınıfı" },
  SUV: { label: "SUV", desc: "Yüksek gövde, ağır ve güçlü" },
  Van: { label: "Van / Ticari", desc: "Geniş gövde, düşük çeviklik" },
  Pickup: { label: "Pick-up", desc: "Yüksek tork, ağır yük" },
  Spor: { label: "Spor", desc: "Yüksek performans" },
  Süper: { label: "Süper", desc: "En üst seviye performans" },
  Klasik: { label: "Klasik", desc: "Nostaljik, düşük güç" },
};

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export const CARS: CarSpec[] = RAW.map((r, i) => ({
  id: `${slug(r.b)}-${slug(r.m)}-${i}`,
  brand: r.b,
  model: r.m,
  year: r.y,
  engine: r.e,
  displacement: r.d,
  fuel: r.f,
  hp: r.hp,
  nm: r.nm,
  vmax: r.v,
  zero: r.z,
  gearbox: r.g,
  drive: r.dr,
  mass: r.kg,
  turbo: r.tu,
  cls: r.cl,
  color: BRAND_COLOR[r.b] ?? "#888888",
  est: r.est,
}));

export const BRANDS: string[] = Array.from(new Set(CARS.map((c) => c.brand)));

export function carPrice(c: CarSpec): number {
  return Math.round((CLASS_PRICE[c.cls] + c.hp * 90) / 500) * 500;
}

export function carLevel(c: CarSpec): number {
  return CLASS_LEVEL[c.cls];
}

export function getCar(id: string): CarSpec | undefined {
  return CARS.find((c) => c.id === id);
}
