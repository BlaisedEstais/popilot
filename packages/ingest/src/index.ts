/** Reading of the sources and masking of personal data (bloc « Comprendre »). */
export { parseCsv, readCsvRecords } from './csv.ts';
export {
  buildDataset,
  type Dataset,
  type DatasetFiles,
  parseLiveOrder,
} from './dataset.ts';
export { parseMail, splitBody } from './eml.ts';
export { detectInjection } from './injection.ts';
export { type FeedbackDraft, feedbackIdAt, sourceKey } from './normalize.ts';
export { demoNowIso, normalizePasted, type PastedMessage } from './paste.ts';
export { PeopleDirectory } from './people.ts';
export { compilePeople, detectPii, isValidIban, maskTexts } from './pii.ts';
