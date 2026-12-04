'use client';

import { Image, type ImageProps } from 'fumadocs-core/framework';
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  use,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import * as Ramka from '@ramka/react/lightbox';
import { useDirection } from '@base-ui/react/direction-provider';
import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { useTranslations } from '@fuma-translate/react';
import { cn } from '@/utils/cn';

export type ImageZoomProps = ImageProps & {
  /**
   * Image props when zoom in
   */
  zoomInProps?: ComponentProps<'img'>;

  /**
   * @deprecated No effect, the viewer no longer uses `react-medium-image-zoom`
   */
  rmiz?: object;

  /**
   * Caption in the viewer
   *
   * @defaultValue `title`
   */
  caption?: ReactNode;
};

interface Item {
  id: string;
  element: HTMLElement;
  image: ImageProps;
  caption?: ReactNode;
}

type Registry = ReturnType<typeof createRegistry>;

const LightboxContext = createContext<Registry | null>(null);

function createRegistry() {
  const items = new Set<Item>();
  const listeners = new Set<() => void>();
  let snapshot: Item[] | undefined;

  function notify() {
    snapshot = undefined;
    for (const listener of listeners) listener();
  }

  return {
    register(item: Item) {
      items.add(item);
      notify();
      return () => {
        items.delete(item);
        notify();
      };
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    // slides follow the document order
    getSnapshot(): Item[] {
      return (snapshot ??= Array.from(items).sort((a, b) =>
        a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      ));
    },
  };
}

export function ImageZoom(props: ImageZoomProps) {
  const registry = use(LightboxContext);
  if (registry) return <Trigger registry={registry} {...props} />;

  return (
    <Lightbox>
      <ImageZoom {...props} />
    </Lightbox>
  );
}

function Trigger({
  registry,
  zoomInProps,
  children,
  caption,
  rmiz: _,
  ...props
}: ImageZoomProps & { registry: Registry }) {
  const id = useId();
  const ref = useRef<HTMLButtonElement>(null);

  // `Lightbox.Trigger` ignores the cleanup of ref callbacks
  useEffect(() =>
    registry.register({
      id,
      element: ref.current!,
      image: {
        src: props.src,
        alt: props.alt,
        width: props.width,
        height: props.height,
        ...zoomInProps,
      },
      caption: caption ?? props.title,
    }),
  );

  return (
    <Ramka.Trigger
      ref={ref}
      itemId={id}
      // a `<button>` breaks prose margin collapsing, an `<a>` nests inside linked images
      render={<span role="button" tabIndex={0} />}
      type={undefined}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.currentTarget.click();
      }}
      className="block w-fit outline-hidden [&_img]:cursor-zoom-in [&:focus-visible_img]:ring-2 [&:focus-visible_img]:ring-fd-ring"
    >
      {({ imageRef, morphRef }) =>
        children ?? (
          <Image
            ref={(node: HTMLImageElement | null) => {
              imageRef(node);
              morphRef(node);
            }}
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 70vw, 900px"
            {...props}
          />
        )
      }
    </Ramka.Trigger>
  );
}

const controlClass =
  'inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-fd-foreground/15 bg-fd-background/60 text-fd-foreground shadow-sm outline-hidden backdrop-blur-xl backdrop-saturate-150 transition-[background-color,scale] duration-150 hover:bg-fd-accent/80 focus-visible:ring-2 focus-visible:ring-fd-ring active:scale-96 [&_svg]:size-4';

const segmentClass =
  'relative inline-flex w-9 items-center justify-center outline-hidden transition-colors hover:bg-fd-accent/80 focus-visible:inset-ring-2 focus-visible:inset-ring-fd-ring disabled:pointer-events-none disabled:opacity-30 [&_svg]:size-4';

// hidden while pulling to close, `visibility` keeps it out of the tab order
const chromeClass =
  'visible opacity-100 [transition:opacity_200ms,visibility_0s_linear_0s] starting:opacity-0 group-data-pulling/lb:invisible group-data-pulling/lb:opacity-0 group-data-pulling/lb:[transition:opacity_200ms,visibility_0s_linear_200ms] group-data-pull-dismissing/lb:invisible group-data-pull-dismissing/lb:opacity-0 group-data-pull-dismissing/lb:transition-none';

/**
 * Browse the zoomable images inside in one viewer
 */
export function Lightbox({ children }: { children: ReactNode }) {
  const t = useTranslations({ note: 'image zoom' });
  const dir = useDirection();
  const [registry] = useState(createRegistry);
  const items = useSyncExternalStore(
    registry.subscribe,
    registry.getSnapshot,
    registry.getSnapshot,
  );
  const solo = items.length < 2;

  return (
    <LightboxContext value={registry}>
      <Ramka.Root dir={dir}>
        {children}
        <Ramka.Portal>
          <Ramka.Backdrop className="fixed inset-0 z-50 bg-fd-background opacity-0 transition-opacity duration-(--lightbox-pull-snap-duration,var(--lightbox-vt-duration,360ms)) ease-(--lightbox-pull-snap-easing,ease-out) data-open:opacity-[calc(1-var(--lightbox-pull-progress,0)*0.6)] data-open:starting:opacity-0 data-pulling:transition-none" />
          <Ramka.Content
            aria-label={t('Image Viewer', { note: 'aria-label' })}
            className="group/lb fixed inset-0 z-50 flex flex-col overscroll-contain text-fd-foreground opacity-0 outline-hidden transition-opacity duration-(--lightbox-vt-duration,360ms) data-open:opacity-100 data-open:starting:opacity-0"
          >
            <div
              className={cn(
                'absolute end-3 top-[calc(0.75rem+env(safe-area-inset-top,0px))] z-2 flex gap-2 max-md:group-data-zoomed/lb:invisible max-md:group-data-zoomed/lb:opacity-0',
                chromeClass,
              )}
            >
              <div
                className={cn(
                  controlClass,
                  'w-auto overflow-hidden hover:bg-fd-background/60 active:scale-100 max-md:hidden',
                )}
              >
                <Ramka.ZoomOut
                  aria-label={t('Zoom Out', { note: 'aria-label' })}
                  className={segmentClass}
                >
                  <ZoomOut />
                </Ramka.ZoomOut>
                <Ramka.ZoomIn
                  aria-label={t('Zoom In', { note: 'aria-label' })}
                  className={cn(
                    segmentClass,
                    'before:absolute before:inset-y-[22%] before:start-0 before:w-px before:bg-fd-foreground/15',
                  )}
                >
                  <ZoomIn />
                </Ramka.ZoomIn>
              </div>
              <Ramka.Close aria-label={t('Close', { note: 'aria-label' })} className={controlClass}>
                <X />
              </Ramka.Close>
            </div>

            <Ramka.Slides
              aria-label={t('Images', { note: 'aria-label' })}
              aria-roledescription={t('carousel', { note: 'aria-roledescription' })}
              className="flex-1 gap-5 [scrollbar-width:none] md:gap-0"
            >
              {items.map((item, i) => (
                <Ramka.Slide
                  key={item.id}
                  className={cn(
                    'h-full min-w-full flex-[0_0_100%] pt-[calc(4rem+env(safe-area-inset-top,0px))] pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:px-12 md:pt-[calc(4.5rem+env(safe-area-inset-top,0px))]',
                    solo
                      ? 'md:pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))]'
                      : 'md:pb-[calc(8.625rem+env(safe-area-inset-bottom,0px))]',
                  )}
                >
                  <Ramka.Item
                    index={i}
                    itemId={item.id}
                    caption={item.caption}
                    aria-roledescription={t('slide', { note: 'aria-roledescription' })}
                    // with thumbnails, the item is a `tabpanel` named by its thumbnail
                    aria-label={
                      solo
                        ? t('{index} of {total}', {
                            variables: { index: String(i + 1), total: String(items.length) },
                          })
                        : undefined
                    }
                  >
                    <Ramka.Zoom>
                      <Ramka.Media className="overflow-hidden md:rounded-lg">
                        <Image
                          sizes="100vw"
                          loading="eager"
                          draggable={false}
                          {...item.image}
                          className={cn('select-none', item.image.className)}
                        />
                      </Ramka.Media>
                    </Ramka.Zoom>
                  </Ramka.Item>
                </Ramka.Slide>
              ))}
            </Ramka.Slides>

            <div
              className={cn(
                'pointer-events-none absolute inset-x-0 bottom-0 z-1 flex flex-col items-center gap-3 px-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] group-data-zoomed/lb:invisible group-data-zoomed/lb:opacity-0',
                solo && 'min-h-[calc(4rem+env(safe-area-inset-bottom,0px))] justify-center',
                chromeClass,
              )}
            >
              <div className="flex max-w-full flex-col items-center text-center">
                <Ramka.Caption className="pointer-events-auto max-w-full truncate text-[0.8125rem] font-medium select-text [&_a]:underline" />
                {!solo && (
                  <Ramka.Counter className="text-[0.6875rem] text-fd-muted-foreground tabular-nums md:sr-only">
                    {({ current, total }) =>
                      t('{index} of {total}', {
                        variables: { index: String(current), total: String(total) },
                      })
                    }
                  </Ramka.Counter>
                )}
              </div>
              {!solo && (
                <Ramka.ThumbnailStrip className="pointer-events-auto relative w-full py-1.25 [mask-image:linear-gradient(to_right,transparent,#000_40px,#000_calc(100%-40px),transparent)] max-md:hidden">
                  <Ramka.ThumbnailStripTrack
                    aria-label={t('Image Thumbnails', { note: 'aria-label' })}
                    className="flex w-max items-center gap-2.5"
                  >
                    {items.map((item, i) => (
                      <Ramka.Thumbnail
                        key={item.id}
                        index={i}
                        className="size-18 overflow-hidden rounded-lg outline-hidden focus-visible:ring-2 focus-visible:ring-fd-ring"
                      >
                        <Image
                          src={item.image.src}
                          alt={item.image.alt}
                          width={item.image.width}
                          height={item.image.height}
                          sizes="4.5rem"
                          draggable={false}
                          className="size-full object-cover"
                        />
                      </Ramka.Thumbnail>
                    ))}
                  </Ramka.ThumbnailStripTrack>
                  <span
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 left-1/2 size-20.5 -translate-1/2 rounded-[calc(var(--radius-lg)+3px)] border-2 border-fd-foreground"
                  />
                </Ramka.ThumbnailStrip>
              )}
            </div>
          </Ramka.Content>
        </Ramka.Portal>
      </Ramka.Root>
    </LightboxContext>
  );
}
