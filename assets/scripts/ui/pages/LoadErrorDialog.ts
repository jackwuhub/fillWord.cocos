import { _decorator, BlockInputEvents, Button, Color, Component, Graphics, Label, Node, UITransform, view } from 'cc';
import { addLabel, makeNode } from '../UIUtil';
import { pages } from '../PageManager';

const { ccclass } = _decorator;

/** 网络关卡/当前关资源加载失败时，提供返回关卡选择的弹窗。 */
@ccclass('LoadErrorDialog')
export class LoadErrorDialog extends Component {
  onShow(data?: unknown): void {
    for (const child of [...this.node.children]) { child.removeFromParent(); child.destroy(); }
    const opts = data as { message?: string; onReturn?: () => void } | undefined;
    const visible = view.getVisibleSize();
    const mw = Math.max(390, visible.width); const mh = Math.max(844, visible.height);
    const dialogW = Math.min(320, mw - 48); const dialogH = 240;
    const mask = makeNode(this.node, 'Mask', mw, mh);
    mask.getComponent(UITransform)!.setContentSize(mw, mh);
    const mg = mask.addComponent(Graphics); mg.fillColor = new Color(40, 40, 40, 160); mg.fillRect(-mw / 2, -mh / 2, mw, mh);
    mask.addComponent(BlockInputEvents);
    const box = makeNode(mask, 'Dialog', dialogW, dialogH); box.setPosition(0, 0);
    const bg = box.addComponent(Graphics); bg.fillColor = new Color(255, 243, 217); bg.lineWidth = 5; bg.strokeColor = new Color(143, 90, 40);
    bg.roundRect(-dialogW / 2, -dialogH / 2, dialogW, dialogH, 24); bg.fill(); bg.stroke();
    const ink = new Color(90, 62, 43);
    const title = addLabel(box, 'Title', '加载失败', { fontSize: Math.min(27, dialogW * 0.085), color: ink, width: dialogW - 36, height: 42 });
    title.node.setPosition(0, 72);
    const msg = addLabel(box, 'Message', opts?.message ?? '当前关卡资源加载失败。', {
      fontSize: Math.min(16, dialogW * 0.05), lineHeight: Math.min(21, dialogW * 0.066), color: ink,
      width: dialogW - 42, height: 60, wrap: true,
    });
    msg.node.setPosition(0, 19);
    msg.overflow = Label.Overflow.SHRINK;
    const btnW = Math.min(220, dialogW - 48); const btnH = 54;
    const btn = makeNode(box, 'ReturnToLevels', btnW, btnH); btn.setPosition(0, -66);
    const g = btn.addComponent(Graphics); g.fillColor = new Color(63,169,245); g.roundRect(-btnW / 2,-btnH / 2,btnW,btnH,btnH/2); g.fill();
    addLabel(btn, 'Text', '返回关卡选择', { fontSize: Math.min(20, btnW * 0.1), color: Color.WHITE, width: btnW - 16, height: btnH });
    const button = btn.addComponent(Button); button.transition = Button.Transition.SCALE;
    btn.on(Button.EventType.CLICK, () => {
      pages.closeOverlay('loaderror');
      if (opts?.onReturn) opts.onReturn(); else pages.show('levels');
    }, btn);
  }
}
