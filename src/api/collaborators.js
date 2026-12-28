import api from './axios';
import { ACTIVITY_PAGE_SIZE } from '../constants/collaboration';

// Every collaborator endpoint lives here so contract changes stay in one file.

/** GET /trainer/collaborators → the owner's pending and active collaborators. */
export const listCollaborators = async () => {
  const { data } = await api.get('/trainer/collaborators');
  return data?.items ?? [];
};

/** POST /trainer/collaborators { email, permissions } → the new pending collaborator. */
export const inviteCollaborator = async ({ email, permissions }) => {
  const { data } = await api.post('/trainer/collaborators', { email, permissions });
  return data;
};

/** PATCH /trainer/collaborators/:id { permissions } → the updated collaborator. */
export const updateCollaboratorAccess = async (id, permissions) => {
  const { data } = await api.patch(`/trainer/collaborators/${id}`, { permissions });
  return data;
};

/** DELETE /trainer/collaborators/:id → revokes a pending invite or removes an active collaborator. */
export const removeCollaborator = async (id) => {
  await api.delete(`/trainer/collaborators/${id}`);
};

/** POST /trainer/collaborators/:id/resend → the invite with a new link and expiry. */
export const resendCollaboratorInvite = async (id) => {
  const { data } = await api.post(`/trainer/collaborators/${id}/resend`);
  return data;
};

/** GET /trainer/collaborators/:id/activity → `{ items, nextCursor }`, newest first. */
export const getCollaboratorActivity = async (id, cursor = null) => {
  const params = cursor ? { cursor, limit: ACTIVITY_PAGE_SIZE } : { limit: ACTIVITY_PAGE_SIZE };
  const { data } = await api.get(`/trainer/collaborators/${id}/activity`, { params });
  return { items: data?.items ?? [], nextCursor: data?.nextCursor ?? null };
};

/** GET /my/collaborations → `{ items, invites }` of the signed-in user. */
export const listMyCollaborations = async () => {
  const { data } = await api.get('/my/collaborations');
  return { items: data?.items ?? [], invites: data?.invites ?? [] };
};

/** POST /my/collaborations/accept { token } → the accepted collaboration. */
export const acceptCollaborationByToken = async (token) => {
  const { data } = await api.post('/my/collaborations/accept', { token });
  return data;
};

/** POST /my/collaborations/decline { token } → `{ id, status: 'DECLINED' }`. */
export const declineCollaborationByToken = async (token) => {
  const { data } = await api.post('/my/collaborations/decline', { token });
  return data;
};

/** POST /my/collaborations/:id/accept → the accepted collaboration. */
export const acceptCollaboration = async (id) => {
  const { data } = await api.post(`/my/collaborations/${id}/accept`);
  return data;
};

/** POST /my/collaborations/:id/decline → `{ id, status: 'DECLINED' }`. */
export const declineCollaboration = async (id) => {
  const { data } = await api.post(`/my/collaborations/${id}/decline`);
  return data;
};

/** DELETE /my/collaborations/:id → the collaborator leaves the owner's account. */
export const leaveCollaboration = async (id) => {
  await api.delete(`/my/collaborations/${id}`);
};

/** GET /collaborator-invites/preview?token= (public) → `{ ownerName, emailMasked, accountExists, status }`. */
export const previewCollaboratorInvite = async (token) => {
  const { data } = await api.get('/collaborator-invites/preview', { params: { token } });
  return data;
};
