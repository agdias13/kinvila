/**
 * The farm scene. For now it is a single flat image; positions are fractions
 * of the image (0 to 1) so they hold at any screen size.
 */
export const farm = {
  image: "/scenes/farm.jpg",
  width: 1920,
  height: 1084,
  /** Which part of the image stays in view when the screen is narrower than the scene. */
  focusX: 0.45,
  /** The corner the events card sits in; nothing the family unlocks may be drawn under it. */
  eventsCorner: "bottom-right" as "bottom-right" | "bottom-left" | "top-right",
  /** Where the birthday balloon points: the top of the mailbox. */
  mailbox: { x: 0.422, y: 0.785 },
} as const;

export type Scene = typeof farm;
