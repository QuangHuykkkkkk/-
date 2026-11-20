import { useContext } from 'react';
import { StudentContext } from '../context/student-context';

/**
 * @returns {{
 *   isStudent: boolean, savedIds: Set<number>, isSaved: (id) => boolean,
 *   toggleSave: (jobId, opts?) => Promise<boolean>, setSaved: (jobId, saved) => void,
 *   overview: object|null, refreshOverview: () => Promise<object|null>
 * }}
 */
export default function useStudent() {
  const context = useContext(StudentContext);
  if (!context) throw new Error('useStudent phải được dùng bên trong <StudentProvider>');
  return context;
}
