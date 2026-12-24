import { FileSpreadsheet, FileText, FileType } from 'lucide-react';

export function fileIcon(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['xlsx', 'csv', 'tsv'].includes(ext)) return { Icon: FileSpreadsheet, tone: 'green' };
  if (ext === 'pdf') return { Icon: FileType, tone: 'red' };
  if (ext === 'docx') return { Icon: FileText, tone: 'blue' };
  return { Icon: FileText, tone: 'purple' };
}
