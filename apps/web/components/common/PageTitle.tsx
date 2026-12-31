/**
 * Names the browser tab. React moves it into the head and takes it away with the page.
 *
 * Every page renders one, so the root layout must not set a title in its metadata:
 * the tab would show whichever came first.
 */
export function PageTitle({ title }: { title?: string }) {
  return <title>{title ? `${title} | SpecForge` : 'SpecForge'}</title>;
}
