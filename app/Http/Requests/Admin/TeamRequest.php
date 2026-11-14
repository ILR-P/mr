<?php

namespace App\Http\Requests\Admin;

use App\Models\Team;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class TeamRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'name' => [
                'required',
                'string',
                'max:40',
                Rule::unique('teams', 'name')->ignore($this->route('team')),
            ],
            'color' => ['required', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'piece' => ['sometimes', 'required', 'string', Rule::in(Team::PIECES)],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Numele echipei este obligatoriu.',
            'name.max' => 'Numele poate avea cel mult 40 de caractere.',
            'name.unique' => 'Există deja o echipă cu acest nume.',
            'color.required' => 'Alege o culoare.',
            'color.regex' => 'Culoarea trebuie să fie în format #RRGGBB.',
            'piece.in' => 'Piesa aleasă nu există.',
        ];
    }
}
