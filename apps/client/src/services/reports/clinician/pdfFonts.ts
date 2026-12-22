import { Font } from '@react-pdf/renderer';

import { pdfFontFiles } from './pdfFontFiles';

/** The font of every PDF, in regular and bold. */
export const PDF_FONT = 'Inter';

Font.register({ family: PDF_FONT, fonts: [{ src: pdfFontFiles.regular }, { src: pdfFontFiles.bold, fontWeight: 'bold' }] });
