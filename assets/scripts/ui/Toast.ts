import { Node, Label, Graphics, Color, UIOpacity, tween, Vec3 } from 'cc';
import { makeNode, addLabel, HALF_W } from './UIUtil';
import { COLORS, DESIGN_SIZE } from '../config/GameConfig';

/** 轻提示：底部浮层，1.4s 后淡出；不改动页面内容 */
export function showToast(root: Node, text: string, duration = 1.4): void {
  const holder = makeNode(root, 'Toast', 300, 40);
  holder.setPosition(0, -DESIGN_SIZE.height / 2 + 150);
  const g = holder.addComponent(Graphics);
  g.fillColor = new Color(0, 0, 0, 175);
  g.roundRect(-150, -20, 300, 40, 20);
  g.fill();
  addLabel(holder, 'Text', text, { fontSize: 14, color: COLORS.white, width: 280, height: 40 });

  const op = holder.addComponent(UIOpacity);
  op.opacity = 0;
  tween(op).to(0.15, { opacity: 255 }).delay(duration).to(0.25, { opacity: 0 })
    .call(() => holder.destroy()).start();
}
