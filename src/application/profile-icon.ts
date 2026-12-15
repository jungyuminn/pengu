import { profileIconId } from "../domain/profile-icon";

export { profileIconId };

export function profileIconUrl(id: number | null | undefined): string | null {
  const value = profileIconId(id);
  return value == null ? null : `https://ddragon.leagueoflegends.com/cdn/16.23.1/img/profileicon/${value}.png`;
}
