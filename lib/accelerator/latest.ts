/* Tells an answer that is still wanted from one that a newer request, or the end of all requests, has replaced. */
export class Latest {
  private turn = 0;

  /* Begins a request. What it returns says whether the request has been replaced since. */
  begin() {
    const mine = ++this.turn;
    return () => mine !== this.turn;
  }

  /* Nothing that was asked for is wanted any more. */
  drop() {
    this.turn++;
  }
}
