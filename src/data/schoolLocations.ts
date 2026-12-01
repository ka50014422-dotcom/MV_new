export type SchoolZone = 'front' | 'center' | 'left' | 'right';

export interface SchoolLocation {
  id: string;
  name: string;
  shortLabel: string;
  zone: SchoolZone;
  zoneLabel: string;
  floors: string;
  wallColor: string;
  roofColor: string;
  description: string;
  highlights: string[];
  labelPosition: [number, number, number];
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  selectionCenter: [number, number, number];
  selectionRadius: number;
}

export const OVERVIEW_CAMERA = {
  position: [42, 38, 56] as [number, number, number],
  target: [0, 2, 2] as [number, number, number],
};

export const ZONE_ORDER: { id: SchoolZone; label: string }[] = [
  { id: 'front', label: 'ด้านหน้า (ทิศใต้)' },
  { id: 'center', label: 'โซนกลาง' },
  { id: 'left', label: 'โซนซ้าย' },
  { id: 'right', label: 'โซนขวา' },
];

export const SCHOOL_LOCATIONS: SchoolLocation[] = [
  {
    id: 'entrance',
    name: 'ประตูทางเข้าและป้ายโรงเรียน',
    shortLabel: 'ประตูทางเข้า · ป้ายโรงเรียน',
    zone: 'front',
    zoneLabel: 'ด้านหน้า (ทิศใต้)',
    floors: 'ด้านหน้าโรงเรียน',
    wallColor: '#fef3c7',
    roofColor: '#ef4444',
    description:
      'ประตูหลักโรงเรียนอนุบาลกาฬสินธุ์ ติดถนนใหญ่พร้อมทางม้าลาย ป้อมยามรักษาความปลอดภัย และป้ายชื่อโรงเรียนขนาดใหญ่',
    highlights: ['ป้ายชื่อโรงเรียนอนุบาลกาฬสินธุ์', 'ประตูทางเข้าหลักและป้อมยาม', 'ถนนใหญ่ ทางม้าลาย และไฟถนน'],
    labelPosition: [2, 8.2, 29],
    cameraPosition: [14, 13, 50],
    cameraTarget: [1, 3.2, 28],
    selectionCenter: [1, 0, 28.5],
    selectionRadius: 9.5,
  },
  {
    id: 'flagpole',
    name: 'เสาธงชาติไทย',
    shortLabel: 'เสาธงชาติ',
    zone: 'center',
    zoneLabel: 'โซนกลาง',
    floors: 'ลานหน้าเสาธง',
    wallColor: '#f8fafc',
    roofColor: '#2563eb',
    description:
      'บริเวณลานหน้าเสาธงชาติไทยด้านหน้าอาคารโดมอเนกประสงค์ ใช้สำหรับกิจกรรมเคารพธงชาติและรวมแถวหน้าเสาธงยามเช้า',
    highlights: ['แท่นเสาธง 3 ชั้นพร้อมแปลงดอกไม้', 'ธงชาติไทยโบกสะบัด', 'ลานกิจกรรมหน้าเสาธง'],
    labelPosition: [-13.5, 13.5, 22.8],
    cameraPosition: [-3, 12, 36],
    cameraTarget: [-13.5, 5.5, 22.8],
    selectionCenter: [-13.5, 0, 22.8],
    selectionRadius: 4.2,
  },
  {
    id: 'buddha',
    name: 'พระพุทธรูปประจำโรงเรียน',
    shortLabel: 'พระพุทธรูปประจำโรงเรียน',
    zone: 'center',
    zoneLabel: 'โซนกลาง',
    floors: 'ลานหน้าเสาธง · หันหน้าเข้าหาโดม',
    wallColor: '#fef3c7',
    roofColor: '#f59e0b',
    description:
      'องค์พระพุทธรูปสีทองสง่างามประดิษฐานบนฐานชุกชีและฐานบัวด้านหน้าเสาธงชาติ หันพระพักตร์เข้าหาอาคารโดมอเนกประสงค์ เป็นศูนย์รวมจิตใจของครูและนักเรียน',
    highlights: ['องค์พระพุทธรูปสีทองปางสมาธิ', 'ฐานบัวและฉัตรทองประดับสองข้าง', 'ไฟส่องสว่างองค์พระยามค่ำคืน'],
    labelPosition: [-10.2, 8.0, 19.6],
    cameraPosition: [-2.2, 7.6, 11.8],
    cameraTarget: [-10.2, 3.3, 19.6],
    selectionCenter: [-10.2, 0, 19.6],
    selectionRadius: 3.4,
  },
  {
    id: 'dome',
    name: 'อาคารโดมอเนกประสงค์',
    shortLabel: 'อาคารโดมอเนกประสงค์',
    zone: 'center',
    zoneLabel: 'โซนกลาง',
    floors: 'โถงหลังคาสูง (อาคารที่ 4)',
    wallColor: '#f1f5f9',
    roofColor: '#0284c7',
    description:
      'อาคารโดมอเนกประสงค์ขนาดใหญ่ใจกลางโรงเรียน โปร่งโล่งรับลม พร้อมสนามกีฬาและลานกิจกรรมในร่มสำหรับนักเรียนทุกคน',
    highlights: ['สนามกีฬาอเนกประสงค์ในร่ม', 'หลังคาโค้งทรงสูงกันแดดกันฝน', 'ระบบไฟส่องสว่างสนามยามค่ำคืน'],
    labelPosition: [-3, 12.2, 8],
    cameraPosition: [15, 16, 26],
    cameraTarget: [-3, 3.5, 8],
    selectionCenter: [-3, 0, 8],
    selectionRadius: 11.5,
  },
  {
    id: 'sci-math',
    name: 'อาคาร วิทย์-คณิต',
    shortLabel: 'อาคาร วิทย์-คณิต (3 ชั้น)',
    zone: 'center',
    zoneLabel: 'โซนกลาง',
    floors: '3 ชั้น · ผนังสีเขียว หลังคาสีเขียว',
    wallColor: '#6ee7b7',
    roofColor: '#15803d',
    description:
      'อาคารเรียน 3 ชั้นโทนสีเขียวสดใสตั้งอยู่ด้านหลังโดมอเนกประสงค์ เป็นศูนย์รวมห้องเรียนพิเศษวิทยาศาสตร์และคณิตศาสตร์',
    highlights: ['ห้องเรียนพิเศษวิทยาศาสตร์-คณิตศาสตร์', 'ห้องปฏิบัติการทดลองวิทยาศาสตร์', 'ระเบียงทางเดินกว้างโปร่ง 3 ชั้น'],
    labelPosition: [-1, 14.5, -10],
    cameraPosition: [15, 17, 10],
    cameraTarget: [-1, 5, -10],
    selectionCenter: [-1, 0, -10],
    selectionRadius: 11.5,
  },
  {
    id: 'pool',
    name: 'สระว่ายน้ำ',
    shortLabel: 'สระว่ายน้ำ',
    zone: 'center',
    zoneLabel: 'โซนกลาง',
    floors: 'สระมาตรฐานกลางแจ้ง (อาคารที่ 6)',
    wallColor: '#38bdf8',
    roofColor: '#0ea5e9',
    description:
      'สระว่ายน้ำมาตรฐานขนาดกว้างพร้อมลู่ว่ายน้ำ แท่นกระโดด รั้วกั้นเพื่อความปลอดภัย และร่มพักผ่อนริมสระ',
    highlights: ['สระว่ายน้ำ 6 ลู่มาตรฐาน', 'แท่นออกตัวและบันไดสเตนเลส', 'รั้วนิรภัยและไฟใต้น้ำยามค่ำคืน'],
    labelPosition: [-7, 7.2, -22],
    cameraPosition: [-22, 15, -8],
    cameraTarget: [-7, 1.5, -22],
    selectionCenter: [-7, 0, -22],
    selectionRadius: 9.5,
  },
  {
    id: 'quality',
    name: 'อาคาร คุณภาพ',
    shortLabel: 'อาคาร คุณภาพ (3 ชั้น)',
    zone: 'center',
    zoneLabel: 'โซนกลาง (ด้านหลัง)',
    floors: '3 ชั้น · ผนังสีน้ำเงิน หลังคาสีฟ้า',
    wallColor: '#3b82f6',
    roofColor: '#38bdf8',
    description:
      'อาคารเรียนสายคุณภาพ 3 ชั้นโทนสีน้ำเงินหลังคาสีฟ้าสดใส ตั้งอยู่บริเวณด้านหลังติดสระว่ายน้ำในบรรยากาศร่มรื่น',
    highlights: ['ห้องเรียนสายคุณภาพ (อาคารที่ 5)', 'ห้องสมุดและมุมเรียนรู้', 'บรรยากาศสงบติดแนวต้นไม้ด้านหลัง'],
    labelPosition: [11, 14.5, -25.5],
    cameraPosition: [-6, 17, -6],
    cameraTarget: [11, 5, -25.5],
    selectionCenter: [11, 0, -25.5],
    selectionRadius: 10.5,
  },
  {
    id: 'chinese',
    name: 'อาคาร ภาษาจีน',
    shortLabel: 'อาคาร ภาษาจีน (3 ชั้น)',
    zone: 'left',
    zoneLabel: 'โซนซ้าย',
    floors: '3 ชั้น · ผนังสีฟ้า หลังคาสีส้ม',
    wallColor: '#7dd3fc',
    roofColor: '#f97316',
    description:
      'อาคารเรียน 3 ชั้นขนาดยาวฝั่งซ้ายของโรงเรียน ตัวอาคารสีฟ้าสดใสตัดกับหลังคาสีส้มอบอุ่นและโคมไฟสไตล์จีน',
    highlights: ['ห้องเรียนสายภาษาจีน (อาคารที่ 2)', 'ห้องคอมพิวเตอร์ 2 และ 3', 'โคมแดงประดับทางเดินชั้นล่าง'],
    labelPosition: [-23, 14.8, 3],
    cameraPosition: [-3, 18, 22],
    cameraTarget: [-23, 5, 3],
    selectionCenter: [-23, 0, 3],
    selectionRadius: 14.5,
  },
  {
    id: 'ep',
    name: 'อาคาร EP',
    shortLabel: 'อาคาร EP (3 ชั้น)',
    zone: 'right',
    zoneLabel: 'โซนขวา',
    floors: '3 ชั้น · ผนังสีชมพู หลังคาสีน้ำเงิน',
    wallColor: '#f9a8d4',
    roofColor: '#1d4ed8',
    description:
      'อาคารหลักฝั่งขวา 3 ชั้นสีชมพูพาสเทลหลังคาสีน้ำเงินเข้ม ตั้งต่อเป็นแถวเดียวกันกับอาคารอนุบาล เป็นที่ตั้งห้องเรียนโครงการ English Program (EP) และฝ่ายบริหาร',
    highlights: ['ห้องเรียนสาย EP (อาคารที่ 1)', 'ห้องผู้อำนวยการและห้องธุรการ', 'เชื่อมต่อเป็นแถวเดียวกับอาคารอนุบาล'],
    labelPosition: [17.5, 14.8, 12.0],
    cameraPosition: [-3, 18, 28],
    cameraTarget: [17.5, 5, 12.0],
    selectionCenter: [17.5, 0, 12.0],
    selectionRadius: 11.5,
  },
  {
    id: 'kindergarten',
    name: 'อาคาร อนุบาล',
    shortLabel: 'อาคาร อนุบาล (2 ชั้น)',
    zone: 'right',
    zoneLabel: 'โซนขวา',
    floors: '2 ชั้น · ผนังสีชมพู หลังคาสีม่วง',
    wallColor: '#fbcfe8',
    roofColor: '#8b5cf6',
    description:
      'อาคารเรียนระดับปฐมวัย 2 ชั้นสีชมพูอ่อนหลังคาสีม่วงน่ารัก ตั้งเรียงต่อเป็นแถวเดียวกันกับอาคาร EP พร้อมทางเชื่อมและสนามเด็กเล่นสีสันสดใสด้านข้าง',
    highlights: ['ห้องเรียนระดับปฐมวัย ต่อแถวเดียวกับอาคาร EP', 'สนามเด็กเล่น สไลเดอร์ และชิงช้า', 'แนวสวนต้นไม้ร่มรื่นริมรั้วฝั่งขวา'],
    labelPosition: [17.5, 11.6, -7.7],
    cameraPosition: [-2, 15, 7],
    cameraTarget: [17.5, 3.8, -7.7],
    selectionCenter: [17.5, 0, -7.7],
    selectionRadius: 9.5,
  },
];
