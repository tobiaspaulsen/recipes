import { Check } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { ingredientAmount } from '../lib/scale'
import { bySection } from '../lib/sections'
import type { Ingredient } from '../lib/useRecipes'

type Props = {
  ingredients: Ingredient[]
  fromServings: number
  toServings: number
  className?: string
  checkable?: { isChecked: (id: string) => boolean; onToggle: (id: string) => void }
}

export function IngredientList({ ingredients, fromServings, toServings, className, checkable }: Props) {
  return bySection(ingredients).map((group, index) => (
    <Fragment key={index}>
      {group.section && <h3 className="part-title">{group.section}</h3>}
      <IngredientRows
        ingredients={group.items}
        fromServings={fromServings}
        toServings={toServings}
        className={className}
        checkable={checkable}
      />
    </Fragment>
  ))
}

function IngredientRows({ ingredients, fromServings, toServings, className, checkable }: Props) {
  return (
    <ul className={className ? `ingredients ${className}` : 'ingredients'} data-checkable={checkable ? true : undefined}>
      {ingredients.map((ingredient) => {
        const amount = ingredientAmount(ingredient, fromServings, toServings)
        const name = (
          <>
            {ingredient.name}
            {ingredient.note && <span className="note">, {ingredient.note}</span>}
          </>
        )
        if (!checkable) {
          return (
            <li key={ingredient.id}>
              <span className="amount">{amount}</span>
              <span>{name}</span>
            </li>
          )
        }
        return (
          <IngredientToggle
            key={ingredient.id}
            amount={amount}
            checked={checkable.isChecked(ingredient.id)}
            onToggle={() => checkable.onToggle(ingredient.id)}
          >
            {name}
          </IngredientToggle>
        )
      })}
    </ul>
  )
}

type ToggleProps = { amount: string; checked: boolean; onToggle: () => void; children: ReactNode }

export function IngredientToggle({ amount, checked, onToggle, children }: ToggleProps) {
  return (
    <li>
      <button type="button" className="ingredient-toggle" role="checkbox" aria-checked={checked} onClick={onToggle}>
        <span className="check" data-on={checked} aria-hidden="true">
          {checked && <Check size={14} strokeWidth={3} />}
        </span>
        <span className="amount">{amount}</span>
        <span>{children}</span>
      </button>
    </li>
  )
}
