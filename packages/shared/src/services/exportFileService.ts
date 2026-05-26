import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';

type ExportTextFileOptions = {
  content: string;
  dialogTitle: string;
  fileName: string;
  mimeType: string;
  uti?: string;
};

export const sanitizeExportFileName = (fileName: string) =>
  fileName
    .trim()
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || `appmayda-export-${Date.now()}.txt`;

export const createDataUrl = (content: string, mimeType: string) =>
  `data:${mimeType};charset=utf-8,${encodeURIComponent(content)}`;

export const exportTextFile = async ({
  content,
  dialogTitle,
  fileName,
  mimeType,
  uti,
}: ExportTextFileOptions) => {
  const safeFileName = sanitizeExportFileName(fileName);

  if (Platform.OS === 'web') {
    await Linking.openURL(createDataUrl(content, mimeType));
    return { fileName: safeFileName, mode: 'web-link' as const };
  }

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('La exportacion de archivos no esta disponible en este dispositivo.');
  }

  const file = new File(Paths.cache, safeFileName);
  file.create({ overwrite: true });
  file.write(content);

  await Sharing.shareAsync(file.uri, {
    UTI: uti,
    dialogTitle,
    mimeType,
  });

  return { fileName: safeFileName, mode: 'shared-file' as const, uri: file.uri };
};
