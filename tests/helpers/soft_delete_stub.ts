/*
 * @kevinjohn/adonisjs-lucid-scoped-models
 *
 * (c) 2026 Kevinjohn Gallagher
 *
 * For the full copyright and license information, please view the LICENSE.md
 * file that was distributed with this source code.
 */

import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import type { BaseModel } from '@adonisjs/lucid/orm'
import { column } from '@adonisjs/lucid/orm'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'

/**
 * Faithful minimal soft-delete mixin replicating `@kevinjohn/adonisjs-lucid-soft-delete`'s
 * `$getQueryFor('delete')` contract (returning a `{ del, delete }` handle instead of a query
 * builder unless force-deleting), used to verify composition in both orders.
 */
export type SoftDeletableConstructor<T extends NormalizeConstructor<typeof BaseModel>> = Omit<
  T,
  'constructor'
> & {
  new (...args: any[]): InstanceType<T> & {
    deletedAt: string | null
    forceDelete(): Promise<void>
  }
}

export function withSoftDeletesStub<T extends NormalizeConstructor<typeof BaseModel>>(
  Superclass: T
): SoftDeletableConstructor<T> {
  const forceDeleting = new WeakSet<object>()

  class SoftDeletableModel extends Superclass {
    @column({ columnName: 'deleted_at' })
    declare deletedAt: string | null

    $getQueryFor(
      action: 'insert' | 'update' | 'delete' | 'refresh',
      client: QueryClientContract
    ): any {
      if (action === 'delete' && !forceDeleting.has(this)) {
        const softDelete = async () => {
          this.deletedAt = '2026-12-25T00:00:00.000Z'
          await this.save()
        }
        return { del: softDelete, delete: softDelete }
      }
      if (action === 'insert') return super.$getQueryFor(action, client)
      return super.$getQueryFor(action, client)
    }

    async delete(): Promise<void> {
      await super.delete()
      if (!forceDeleting.has(this)) {
        this.$isDeleted = false
      }
    }

    async forceDelete(): Promise<void> {
      forceDeleting.add(this)
      try {
        await this.delete()
      } finally {
        forceDeleting.delete(this)
      }
    }
  }

  return SoftDeletableModel as unknown as SoftDeletableConstructor<T>
}
