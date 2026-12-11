import React, { Suspense, useCallback, useMemo } from 'react';
import { Compass, Info } from 'lucide-react';
import { buildTree } from '../../lib/cmsLogic';
import { useRouter } from '../../lib/router';
import type { ClassOfficerRecord, PublicSitePayload } from '../../lib/types';
import { officerToIdentitySubject } from '../ui/IdentityCard';
import { EyebrowHeading, InnerPageBanner, PillButton } from '../ui/ReferencePrimitives';
import { OrgTree } from '../structure/OrgTree';

const IdentityCardDialog = React.lazy(() => import('../ui/IdentityCardDialog'));

export function StructurePage({ data }: { data: PublicSitePayload }) {
  const { settings, structure, students } = data;
  const { pathname, search, navigate } = useRouter();

  const treeResult = useMemo(() => buildTree(structure), [structure]);

  const orderedOfficers = useMemo(() => {
    const out: ClassOfficerRecord[] = [];
    const walk = (nodes: typeof treeResult.roots) => {
      for (const n of nodes) {
        out.push(n.officer);
        walk(n.children);
      }
    };
    walk(treeResult.roots);
    return out;
  }, [treeResult]);

  const cardSubjects = useMemo(
    () => orderedOfficers.map((officer) => officerToIdentitySubject(officer, students, settings)),
    [orderedOfficers, students, settings],
  );

  const kartuId = useMemo(() => new URLSearchParams(search).get('kartu') || '', [search]);

  const activeIndex = useMemo(() => {
    if (!kartuId) return null;
    const idx = cardSubjects.findIndex((item) => item.id === kartuId);
    return idx >= 0 ? idx : null;
  }, [kartuId, cardSubjects]);

  const updateKartuQuery = useCallback(
    (nextId: string | null, replace = false) => {
      const params = new URLSearchParams(search);
      if (nextId) {
        params.set('kartu', nextId);
      } else {
        params.delete('kartu');
      }
      const q = params.toString();
      navigate(q ? `${pathname}?${q}` : pathname, { preserveScroll: true, replace });
    },
    [navigate, pathname, search],
  );

  const handleSelectOfficer = useCallback(
    (officer: ClassOfficerRecord) => {
      updateKartuQuery(officer.id, false);
    },
    [updateKartuQuery],
  );

  const handleCloseDialog = useCallback(() => {
    updateKartuQuery(null, false);
  }, [updateKartuQuery]);

  const handleChangeIndex = useCallback(
    (nextIdx: number) => {
      const target = cardSubjects[nextIdx];
      if (target) {
        updateKartuQuery(target.id, true);
      }
    },
    [cardSubjects, updateKartuQuery],
  );

  return (
    <>
      <InnerPageBanner
        title={`Struktur Kelas ${settings.className}`}
        subtitle={`Wali kelas dan jajaran pengurus kelas ${settings.className} ${settings.schoolName} periode ${settings.academicPeriod}.`}
        breadcrumbs={[{ label: 'Struktur Kelas' }]}
        backgroundImage={settings.heroSlides[0]?.imageUrl}
      />

      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <EyebrowHeading
              eyebrow="BAGAN ORGANISASI"
              icon={<Compass size={15} />}
              lead="Pohon Struktur"
              highlight={`Kelas ${settings.className}`}
              align="center"
            />
            <p className="mt-3 text-sm sm:text-base text-[#334155]">
              Klik kartu wali kelas atau pengurus untuk membuka kartu identitas lengkap dan catatan peran mereka.
            </p>
          </div>

          {structure.length === 0 ? (
            <div className="max-w-xl mx-auto rounded-[28px] bg-[#EAF1F8] p-8 text-center">
              <p className="text-base font-bold text-[#17365D]">
                Susunan pengurus harian siswa belum ditambahkan
              </p>
              <p className="mt-2 text-sm text-[#334155]">
                Admin kelas dapat menambahkan Wali Kelas, Ketua Kelas, Wakil Ketua, Sekretaris, dan Bendahara melalui Panel Admin CMS tanpa mengubah kode.
              </p>
              <div className="mt-6">
                <PillButton href="/anggota" variant="navy">
                  Lihat Direktori Anggota
                </PillButton>
              </div>
            </div>
          ) : (
            <>
              <OrgTree
                roots={treeResult.roots}
                students={students}
                onSelectOfficer={handleSelectOfficer}
              />

              <div className="mt-10 flex flex-wrap items-center justify-center gap-3 text-xs text-[#334155]">
                <span className="inline-flex items-center gap-2 rounded-full bg-[#EAF1F8] px-4 py-2 font-semibold text-[#17365D]">
                  <Info size={14} className="text-[#245A92]" aria-hidden="true" />
                  <span>Ketuk pengurus manapun untuk melihat kartu identitas &amp; balik kartu</span>
                </span>
              </div>
            </>
          )}
        </div>
      </section>

      {activeIndex !== null && (
        <Suspense fallback={null}>
          <IdentityCardDialog
            items={cardSubjects}
            activeIndex={activeIndex}
            settings={settings}
            onClose={handleCloseDialog}
            onChangeIndex={handleChangeIndex}
          />
        </Suspense>
      )}
    </>
  );
}
