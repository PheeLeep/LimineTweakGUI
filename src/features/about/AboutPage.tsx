import { useState } from "react";
import { Card } from "react-bootstrap";
// lucide v1 dropped brand icons, so no GitHub mark - GitBranch stands in.
import { Bug, ExternalLink, GitBranch, User, type LucideIcon } from "lucide-react";
import { Page } from "../../components/Page";
import { openExternal } from "../../lib/openExternal";

const AUTHOR = "PheeLeep";
const AUTHOR_URL = "https://github.com/PheeLeep";
const REPO_URL = "https://github.com/PheeLeep/LimineTweakGUI";
const ISSUES_URL = `${REPO_URL}/issues`;
/** Redirects to avatars.githubusercontent.com. */
const AUTHOR_AVATAR = `${AUTHOR_URL}.png?size=160`;

export function AboutPage() {
  return (
    <Page title="About">
      <header className="about-hero">
        <h2 className="about-hero__title">LimineTweakGUI</h2>
        <p className="about-hero__version">Version {__APP_VERSION__}</p>
        <p className="text-body-secondary mb-0">
          A GUI configuration tweak for the Limine bootloader.
        </p>
      </header>

      <Card>
        <Card.Body className="p-2">
          <LinkRow
            Icon={User}
            avatarUrl={AUTHOR_AVATAR}
            title={AUTHOR}
            hint="Author"
            onClick={() => void openExternal(AUTHOR_URL)}
          />
          <LinkRow
            Icon={GitBranch}
            title="PheeLeep/LimineTweakGUI"
            hint="Source repository"
            onClick={() => void openExternal(REPO_URL)}
          />
          <LinkRow
            Icon={Bug}
            title="Report an issue"
            hint="Bugs and feature requests"
            onClick={() => void openExternal(ISSUES_URL)}
          />
        </Card.Body>
      </Card>

      <p className="text-body-secondary small mt-3 mb-0">
        Released under the MIT License.
      </p>
    </Page>
  );
}

/** Rows are buttons, not links: an <a href> would navigate the webview away
 *  from the app, so everything outbound goes through the opener plugin. */
function LinkRow({
  Icon,
  avatarUrl,
  title,
  hint,
  onClick,
}: {
  Icon: LucideIcon;
  avatarUrl?: string;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  // The avatar is the one thing here that needs the network. Offline or if
  // GitHub is unreachable, fall back to the icon rather than a broken image.
  const [avatarBroken, setAvatarBroken] = useState(false);

  return (
    <button type="button" className="link-row" onClick={onClick}>
      <span className="link-row__icon" aria-hidden="true">
        {avatarUrl && !avatarBroken ? (
          <img
            className="link-row__avatar"
            src={avatarUrl}
            alt=""
            loading="lazy"
            onError={() => setAvatarBroken(true)}
          />
        ) : (
          <Icon />
        )}
      </span>
      <span className="link-row__text">
        <span className="link-row__title">{title}</span>
        <span className="link-row__hint">{hint}</span>
      </span>
      <ExternalLink className="icon-sm link-row__arrow" aria-hidden="true" />
    </button>
  );
}
