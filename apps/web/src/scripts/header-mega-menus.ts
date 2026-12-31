interface MegaEntry {
  root: HTMLElement
  trigger: HTMLButtonElement
  suppressFocusReopen: boolean
  isHovered: boolean
}

function isNodeInside(container: HTMLElement, target: EventTarget | null): boolean {
  if (!target) return false
  if (target === container) return true
  return typeof container.contains === 'function' ? container.contains(target as Node) : false
}

export function initDesktopMegaMenus(doc: Document = document): void {
  const roots = Array.from(doc.querySelectorAll<HTMLElement>('[data-desktop-mega]'))
  const entries: MegaEntry[] = []

  for (const root of roots) {
    if (root.dataset.desktopMegaBound === 'true') continue
    const trigger = root.querySelector<HTMLButtonElement>('[data-desktop-mega-trigger]')
    if (!trigger) continue
    root.dataset.desktopMegaBound = 'true'
    trigger.setAttribute('aria-haspopup', 'true')
    if (!trigger.hasAttribute('aria-expanded')) {
      trigger.setAttribute('aria-expanded', 'false')
    }
    entries.push({ root, trigger, suppressFocusReopen: false, isHovered: false })
  }

  if (entries.length === 0) return

  const isMenuVisible = (entry: MegaEntry): boolean =>
    entry.root.hasAttribute('data-open') || (!entry.root.hasAttribute('data-dismissed') && (entry.isHovered || isNodeInside(entry.root, doc.activeElement)))

  const syncExpanded = (entry: MegaEntry) => {
    entry.trigger.setAttribute('aria-expanded', String(isMenuVisible(entry)))
  }

  const isMenuOpen = (entry: MegaEntry): boolean => isMenuVisible(entry) || entry.trigger.getAttribute('aria-expanded') === 'true'

  const closeMenu = (entry: MegaEntry, options: { dismiss?: boolean; restoreFocus?: boolean } = {}) => {
    const { dismiss = true, restoreFocus = false } = options
    entry.root.removeAttribute('data-open')
    if (dismiss) entry.root.setAttribute('data-dismissed', '')
    else entry.root.removeAttribute('data-dismissed')
    if (restoreFocus) {
      entry.suppressFocusReopen = true
      try {
        entry.trigger.focus()
      } finally {
        entry.suppressFocusReopen = false
      }
    }
    syncExpanded(entry)
  }

  const openMenu = (entry: MegaEntry, options: { explicit?: boolean } = {}) => {
    for (const other of entries) {
      if (other !== entry) {
        other.root.removeAttribute('data-open')
        syncExpanded(other)
      }
    }
    entry.root.removeAttribute('data-dismissed')
    if (options.explicit) entry.root.setAttribute('data-open', '')
    syncExpanded(entry)
  }

  for (const entry of entries) {
    entry.root.addEventListener('pointerenter', (event) => {
      if ((event as PointerEvent).pointerType === 'touch') return
      entry.isHovered = true
      openMenu(entry, { explicit: false })
    })

    entry.root.addEventListener('pointerleave', (event) => {
      if ((event as PointerEvent).pointerType === 'touch') return
      entry.isHovered = false
      if (!isNodeInside(entry.root, doc.activeElement)) {
        entry.root.removeAttribute('data-dismissed')
      }
      syncExpanded(entry)
    })

    entry.root.addEventListener('focusin', () => {
      if (entry.suppressFocusReopen) return
      openMenu(entry, { explicit: false })
    })

    entry.root.addEventListener('focusout', (event) => {
      const next = (event as FocusEvent).relatedTarget
      if (isNodeInside(entry.root, next)) return
      if (!entry.isHovered) {
        entry.root.removeAttribute('data-open')
        entry.root.removeAttribute('data-dismissed')
      } else {
        entry.root.removeAttribute('data-open')
      }
      const visible = entry.root.hasAttribute('data-open') || (!entry.root.hasAttribute('data-dismissed') && entry.isHovered)
      entry.trigger.setAttribute('aria-expanded', String(visible))
    })

    entry.trigger.addEventListener('click', () => {
      if (entry.root.hasAttribute('data-open')) {
        closeMenu(entry, { dismiss: true })
      } else {
        openMenu(entry, { explicit: true })
      }
    })
  }

  doc.addEventListener('keydown', (event) => {
    if ((event as KeyboardEvent).key !== 'Escape') return
    const focusedEntry = entries.find((entry) => isNodeInside(entry.root, doc.activeElement) && isMenuOpen(entry))
    const activeEntry = focusedEntry ?? entries.find((entry) => isMenuOpen(entry))
    if (!activeEntry) return
    const hadFocusInside = isNodeInside(activeEntry.root, doc.activeElement)
    closeMenu(activeEntry, { dismiss: true, restoreFocus: hadFocusInside })
  })

  const closeOutside = (event: Event) => {
    for (const entry of entries) {
      if (!isMenuOpen(entry)) continue
      if (isNodeInside(entry.root, event.target)) continue
      closeMenu(entry, { dismiss: true })
    }
  }

  doc.addEventListener('pointerdown', closeOutside)
  doc.addEventListener('click', closeOutside)
}
