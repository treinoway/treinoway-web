import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Plus } from 'lucide-react';
import Badge from '../../components/ds/Badge';
import ConfirmDialog from '../../components/ds/ConfirmDialog';
import LibraryPageHeader from '../../components/LibraryPageHeader';
import LibraryListView from '../../components/LibraryListView';
import { LibraryListRow } from '../../components/LibraryList';
import LibraryFilterBar from '../../components/LibraryFilterBar';
import Select from '../../components/Select';
import { useToast } from '../../contexts/ToastContext';
import { useCollaboration } from '../../contexts/CollaborationContext';
import useConfirmDialog from '../../hooks/useConfirmDialog';
import useLibraryList from '../../hooks/useLibraryList';
import { PROTOCOL_TYPE_OPTIONS, getProtocolTypeLabel } from '../../constants/protocolTypes';
import { TRAINING_LEVEL_OPTIONS, getLevelLabel } from '../../constants/trainingLevels';
import { getRoutineDraft, clearRoutineDraft, cleanupDraftResources } from '../../utils/routineDraft';
import formatRelativeTime from '../../utils/relativeTime';
import { t } from '../../i18n';

const ENDPOINT = '/trainer/protocol-templates';
const NEW_ROUTINE_PATH = '/trainer/routines/new';
const ALL_FILTER = 'all';

const TYPE_FILTERS = [
  { value: ALL_FILTER, label: 'Todos' },
  ...PROTOCOL_TYPE_OPTIONS,
];

const COLUMNS = [
  { key: 'type', label: 'Tipo' },
  { key: 'level', label: 'Nível' },
  { key: 'status', label: 'Status' },
  { key: 'duration', label: 'Duração' },
  { key: 'trainings', label: 'Treinos' },
];

const countLabel = (count) => `${count} ${count === 1 ? 'treino' : 'treinos'}`;

const isReady = (template) => (template.scheduleTemplatesCount ?? template.trainingsCount ?? 0) > 0;

const hasDraftContent = (draft) =>
  !!draft &&
  (!!draft.data.name?.trim() ||
    !!draft.data.trainingIds?.length ||
    !!(draft.data.meta && Object.values(draft.data.meta).some((v) => v != null && v !== '')));

// Badge for a categorical label, or null (rendered as "—") when the label is missing.
const buildLabelBadge = (label, tone) =>
  (label && label !== '-' ? <Badge tone={tone}>{label}</Badge> : null);

// Table cells of a saved routine, keyed by column.
const buildTemplateCells = (template) => ({
  type: buildLabelBadge(template.type && getProtocolTypeLabel(template.type), 'brand'),
  level: buildLabelBadge(template.trainingLevel && getLevelLabel(template.trainingLevel), 'neutral'),
  status: isReady(template)
    ? <Badge tone="success">Pronta</Badge>
    : <Badge tone="warning">Rascunho</Badge>,
  duration: template.defaultDurationWeeks ? `${template.defaultDurationWeeks} semanas` : null,
  trainings: countLabel(template.scheduleTemplatesCount ?? template.trainingsCount ?? 0),
});

// Table cells of the local draft row: only status and trainings are known.
const buildDraftCells = (draft) => ({
  status: <Badge tone="warning">Em andamento</Badge>,
  trainings: countLabel(draft.data.trainingIds?.length ?? 0),
});

// "Exemplo" badge shown beside the title of an example routine.
const buildExampleBadge = (template) =>
  (template.isExample ? <Badge tone="neutral">{t('protocolTemplates.exampleBadge')}</Badge> : null);

const ProtocolTemplates = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { dialogProps, requestConfirm } = useConfirmDialog();
  const [draft, setDraft] = useState(() => getRoutineDraft());
  const [type, setType] = useState('');
  const [trainingLevel, setTrainingLevel] = useState('');

  const list = useLibraryList({
    endpoint: ENDPOINT,
    filters: { type, trainingLevel },
    requestConfirm,
  });

  const visibleDraft = hasDraftContent(draft) ? draft : null;
  const hasActiveFilters = !!list.q || !!type || !!trainingLevel;
  // The local draft is client-only: it cannot be paginated/filtered server-side,
  // so it only shows with no active filters.
  const showDraftRow = !!visibleDraft && !hasActiveFilters;
  const isEmptyLibrary = list.total === 0 && !visibleDraft && !hasActiveFilters;
  const canEdit = useCollaboration().can('library', 'edit');
  const canCreate = canEdit && list.status === 'ready' && !isEmptyLibrary;

  const goToNew = () => navigate(NEW_ROUTINE_PATH);

  const handleDiscardDraft = () => {
    requestConfirm({
      message: 'Descartar este rascunho? Os treinos e exercícios criados aqui também serão apagados.',
      confirmLabel: 'Descartar',
      busyLabel: 'Descartando…',
      onConfirm: async () => {
        try {
          const result = await cleanupDraftResources(draft);
          if (result.failureCount > 0) {
            showToast(`Rascunho descartado, mas ${result.failureCount} item(ns) não puderam ser apagados.`, 'warning');
          } else {
            showToast('Rascunho descartado.', 'success');
          }
        } catch {
          showToast('Erro ao descartar rascunho.', 'error');
        } finally {
          clearRoutineDraft();
          setDraft(null);
        }
      },
    });
  };

  const trainingLevelSelect = (
    <Select
      value={trainingLevel}
      onChange={(e) => setTrainingLevel(e.target.value)}
      aria-label="Filtrar por nível"
    >
      <option value="">Todos os níveis</option>
      {TRAINING_LEVEL_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </Select>
  );

  const toolbar = (
    <LibraryFilterBar
      searchValue={list.searchInput}
      onSearchChange={list.setSearchInput}
      searchPlaceholder="Buscar rotina por nome ou tipo…"
      searchAriaLabel="Buscar rotina"
      filtersAriaLabel="Filtrar rotinas por tipo"
      filters={TYPE_FILTERS}
      filterCounts={{ [type || ALL_FILTER]: list.total }}
      activeFilter={type || ALL_FILTER}
      onFilterChange={(value) => setType(value === ALL_FILTER ? '' : value)}
      sortSelect={trainingLevelSelect}
    />
  );

  const draftRow = showDraftRow && (
    <LibraryListRow
      key="local-draft"
      title={visibleDraft.data.name?.trim() || 'Sem nome'}
      subtitle={`Rascunho salvo ${formatRelativeTime(visibleDraft.savedAt)}`}
      cells={buildDraftCells(visibleDraft)}
      onOpen={goToNew}
      ariaLabel="Continuar rascunho em andamento"
      rowMenuProps={{
        ariaLabel: 'Ações do rascunho',
        onDelete: handleDiscardDraft,
        deleteLabel: 'Descartar',
        extraItems: [{ label: 'Continuar editando', onClick: goToNew, danger: false }],
      }}
    />
  );

  return (
    <div>
      <LibraryPageHeader
        icon={ClipboardList}
        title="Rotinas"
        actions={canCreate && (
          <button type="button" className="btn btn--primary btn--lg" onClick={goToNew}>
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
            Nova rotina
          </button>
        )}
      />

      <LibraryListView
        status={list.status}
        loadError={list.loadError}
        errorTitle="Não foi possível carregar as rotinas"
        onRetry={list.reload}
        isEmptyLibrary={isEmptyLibrary}
        empty={{
          icon: ClipboardList,
          title: 'Sem rotinas ainda',
          description: 'Comece pelo treino, não pelo dia: crie o Treino A, B, C… O dia da semana é opcional e você atribui depois.',
          actionLabel: canEdit ? 'Criar primeira rotina' : undefined,
          onAction: canEdit ? goToNew : undefined,
        }}
        toolbar={toolbar}
        refetching={list.refetching}
        nameLabel="Rotina"
        columns={COLUMNS}
        selectable={canEdit}
        batch={canEdit && list.items.length > 0 ? {
          allSelected: list.allSelected,
          selectedCount: list.selectedIds.length,
          onToggleSelectAll: list.toggleSelectAll,
          onDelete: list.deleteSelected,
        } : null}
        isNoResults={hasActiveFilters}
        noResultsMessage="Nenhuma rotina corresponde aos filtros atuais."
        footer={{
          shown: list.items.length,
          total: list.total,
          noun: 'rotina',
          nounPlural: 'rotinas',
          loading: list.loadingMore,
          onShowMore: list.loadMore,
        }}
      >
        {draftRow}
        {list.items.map((template) => (
          <LibraryListRow
            key={template.id}
            title={template.name}
            titleBadge={buildExampleBadge(template)}
            cells={buildTemplateCells(template)}
            selectable={canEdit}
            selected={list.selectedIds.includes(template.id)}
            onToggleSelect={() => list.toggleSelect(template.id)}
            selectAriaLabel={`Selecionar ${template.name}`}
            onOpen={() => navigate(`/trainer/routines/${template.id}`)}
            ariaLabel={`Abrir rotina ${template.name}`}
            rowMenuProps={canEdit ? {
              ariaLabel: `Ações da rotina ${template.name}`,
              onEdit: () => navigate(`/trainer/routines/${template.id}/edit`),
              onDelete: () => list.deleteOne({
                id: template.id,
                message: `Excluir "${template.name}"? Esta ação não pode ser desfeita.`,
                successMessage: 'Rotina excluída.',
              }),
            } : undefined}
          />
        ))}
      </LibraryListView>

      {dialogProps && <ConfirmDialog {...dialogProps} />}
    </div>
  );
};

export default ProtocolTemplates;
