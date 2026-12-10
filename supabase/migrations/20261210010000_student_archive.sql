/*
  # Student archive / unarchive

  Adds an archive flag to students and a SECURITY DEFINER function that decides who may toggle it.

  Who may archive / unarchive a student (same school only):
    - super_admin and admin
    - the student's Form Master (a teacher who is classes.class_teacher_id, or listed in
      class_teachers, for the student's class)

  Archived students stay in the student list (marked "Archived") and keep all their records.
*/

ALTER TABLE public.students ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS archived_by uuid;

CREATE INDEX IF NOT EXISTS students_school_archived_idx ON public.students (school_id, archived_at);

CREATE OR REPLACE FUNCTION public.set_student_archived(p_student_id uuid, p_archived boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_school uuid;
  v_class uuid;
  v_allowed boolean := false;
  v_result jsonb;
BEGIN
  SELECT role, school_id INTO v_role, v_school FROM profiles WHERE id = auth.uid();
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT class_id INTO v_class FROM students WHERE id = p_student_id AND school_id = v_school;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student not found or access denied';
  END IF;

  IF v_role IN ('super_admin', 'admin') THEN
    v_allowed := true;
  ELSIF v_role = 'teacher' THEN
    v_allowed :=
      EXISTS (
        SELECT 1 FROM classes c
        WHERE c.class_teacher_id = auth.uid()
          AND (
            c.id = v_class
            OR c.id IN (SELECT se.class_id FROM student_enrollments se WHERE se.student_id = p_student_id AND se.status = 'active')
          )
      )
      OR EXISTS (
        SELECT 1 FROM class_teachers ct
        WHERE ct.teacher_id = auth.uid()
          AND (
            ct.class_id = v_class
            OR ct.class_id IN (SELECT se.class_id FROM student_enrollments se WHERE se.student_id = p_student_id AND se.status = 'active')
          )
      );
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Only admins, super admins and the student''s form master can archive or unarchive students';
  END IF;

  UPDATE students
  SET archived_at = CASE WHEN p_archived THEN now() ELSE NULL END,
      archived_by = CASE WHEN p_archived THEN auth.uid() ELSE NULL END,
      updated_at = now()
  WHERE id = p_student_id AND school_id = v_school
  RETURNING to_jsonb(students.*) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_student_archived(uuid, boolean) TO authenticated;
