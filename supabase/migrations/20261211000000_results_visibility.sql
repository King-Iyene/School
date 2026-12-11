/*
  # Result visibility rules (grades SELECT)

  Who may read grade rows:
    - super_admin, admin, principal, head_teacher, accountant: every class in their school, published or not
    - teacher / nur_prim_teacher: scores they entered, subjects they teach, classes where they are
      the Form Master (full class results); any other class only once its results are published
    - student / parent: their own / their children's grades ONLY once the class results for that
      term have been published (result_compilations.status = 'published')

  Previously every teacher could read every grade, and students/parents could read raw grade rows
  before results were published.
*/

CREATE OR REPLACE FUNCTION public.results_are_published(p_class uuid, p_term uuid, p_year uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.result_compilations rc
    WHERE rc.class_id = p_class AND rc.term_id = p_term
      AND rc.academic_year_id = p_year AND rc.status = 'published'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_form_master_of(p_class uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = p_class AND c.class_teacher_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.class_teachers ct WHERE ct.class_id = p_class AND ct.teacher_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.teaches_class_subject(p_class uuid, p_subject uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subject_teacher_assignments a
    WHERE a.class_id = p_class AND a.subject_id = p_subject AND a.teacher_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.class_in_my_school(p_class uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = p_class AND c.school_id = public.get_my_school_id());
$$;

DROP POLICY IF EXISTS "Students can view own grades" ON public.grades;
DROP POLICY IF EXISTS "Parents can view children grades" ON public.grades;
DROP POLICY IF EXISTS "Teachers and admins can view grades" ON public.grades;
DROP POLICY IF EXISTS "Teachers admins and principal can view grades" ON public.grades;
DROP POLICY IF EXISTS "Grades visible by role and publication" ON public.grades;

CREATE POLICY "Grades visible by role and publication"
  ON public.grades FOR SELECT
  TO authenticated
  USING (
    -- School leadership / accounts: everything in their own school
    (public.get_my_role() IN ('super_admin', 'admin', 'principal', 'head_teacher', 'accountant')
      AND public.class_in_my_school(class_id))
    -- Teachers: own entries, subjects they teach, their form class, or published results
    OR (public.get_my_role() IN ('teacher', 'nur_prim_teacher')
      AND public.class_in_my_school(class_id)
      AND (
        teacher_id = auth.uid()
        OR public.teaches_class_subject(class_id, subject_id)
        OR public.is_form_master_of(class_id)
        OR public.results_are_published(class_id, term_id, academic_year_id)
      ))
    -- Students: own grades, only once published
    OR (student_id = auth.uid()
      AND public.results_are_published(class_id, term_id, academic_year_id))
    -- Parents: their children's grades, only once published
    OR (EXISTS (
          SELECT 1 FROM public.parent_student_links psl
          WHERE psl.parent_id = auth.uid() AND psl.student_id = grades.student_id)
      AND public.results_are_published(class_id, term_id, academic_year_id))
  );

-- Form masters of nursery/primary classes and head teachers also need to compile/publish
DROP POLICY IF EXISTS "Teachers and admins can insert result compilations" ON public.result_compilations;
CREATE POLICY "Teachers and admins can insert result compilations"
  ON public.result_compilations FOR INSERT TO authenticated
  WITH CHECK (
    school_id = get_my_school_id()
    AND get_my_role() IN ('super_admin', 'admin', 'principal', 'head_teacher', 'teacher', 'nur_prim_teacher')
  );

DROP POLICY IF EXISTS "Teachers and admins can update result compilations" ON public.result_compilations;
CREATE POLICY "Teachers and admins can update result compilations"
  ON public.result_compilations FOR UPDATE TO authenticated
  USING (
    school_id = get_my_school_id()
    AND get_my_role() IN ('super_admin', 'admin', 'principal', 'head_teacher', 'teacher', 'nur_prim_teacher')
  )
  WITH CHECK (
    school_id = get_my_school_id()
    AND get_my_role() IN ('super_admin', 'admin', 'principal', 'head_teacher', 'teacher', 'nur_prim_teacher')
  );
