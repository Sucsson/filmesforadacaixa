import { json, getUser, getSub, subActive, isAdmin, getCredits } from '../_lib.js';
export const onRequestGet = async ({ request, env }) => {
  const user = await getUser(request, env);
  if (!user) return json({ loggedIn: false });
  const sub = await getSub(env, user.email);
  return json({
    loggedIn: true,
    email: user.email,
    admin: isAdmin(user, env),
    active: isAdmin(user, env) || subActive(sub),
    until: sub ? sub.until : null,
    status: sub ? sub.status : null,
    credits: await getCredits(env, user.email).catch(() => 0),
  });
};
