import { webview } from '@kit.ArkWeb';

/**
 * SMPS Lab 鸿蒙外壳
 * ---------------------------------------------------------------
 * 页面本体在 resources/rawfile/smps-lab/ 里（就是原来的零依赖静态站点）。
 * 这里只负责三件事：
 *   1. 用 Web 组件加载本地 rawfile 页面（不联网、不需要 INTERNET 权限）
 *   2. 打开 DOM Storage，否则学习进度（localStorage）不会保存
 *   3. 接管返回键：先让网页后退（hash 路由），退无可退再交给系统
 */
@Entry
@Component
struct Index {
  private controller: webview.WebviewController = new webview.WebviewController();
  @State private loading: boolean = true;
  @State private failMsg: string = '';

  build() {
    Stack({ alignContent: Alignment.Center }) {
      Web({ src: $rawfile('smps-lab/index.html'), controller: this.controller })
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .zoomAccess(false)
        .horizontalScrollBarAccess(false)
        .verticalScrollBarAccess(false)
        .onPageEnd(() => {
          this.loading = false;
        })
        .onErrorReceive((event) => {
          if (event && event.error) {
            this.failMsg = event.error.getErrorInfo();
            this.loading = false;
          }
        })
        .width('100%')
        .height('100%')

      if (this.loading) {
        Column() {
          LoadingProgress()
            .width(44)
            .height(44)
            .color('#3ad9c0')
          Text('正在载入 SMPS Lab…')
            .fontSize(13)
            .fontColor('#8b98a9')
            .margin({ top: 14 })
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.Center)
        .backgroundColor('#0a0e15')
      }

      if (this.failMsg.length > 0) {
        Column() {
          Text('页面加载失败')
            .fontSize(16)
            .fontColor('#e6edf3')
          Text(this.failMsg)
            .fontSize(12)
            .fontColor('#8b98a9')
            .margin({ top: 10 })
            .padding({ left: 28, right: 28 })
            .textAlign(TextAlign.Center)
        }
        .width('100%')
        .height('100%')
        .justifyContent(FlexAlign.Center)
        .backgroundColor('#0a0e15')
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#0a0e15')
  }

  onBackPress(): boolean {
    try {
      if (this.controller.accessBackward()) {
        this.controller.backward();
        return true;
      }
    } catch (e) {
      return false;
    }
    return false;
  }
}
