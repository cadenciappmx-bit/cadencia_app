import { navigate, useRoute } from "../router";

export const useRouter = () => ({ push: navigate, replace: navigate, back: () => navigate("/"), refresh: () => {} });
export const usePathname = () => useRoute().path;
export const useSearchParams = () => new URLSearchParams(useRoute().query);
